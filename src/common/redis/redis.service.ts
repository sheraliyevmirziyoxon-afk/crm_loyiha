import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

const INCREMENT = `
local count = redis.call('INCR', KEYS[1])
if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count`;

const DELETE_IF_EQUALS = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

/** Redis faqat OTP uchun kerak, shu sabab ulanmasa ham ilova ishga tushaveradi. */
@Injectable()
export class RedisService implements OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);
    private readonly client: Redis;

    constructor(config: ConfigService) {
        this.client = new Redis(config.get<string>('REDIS_URL') || 'redis://localhost:6379', {
            lazyConnect: true,
            maxRetriesPerRequest: 1,
        });
        this.client.on('error', (error) => this.logger.error(`Redis: ${error.message}`));
    }

    /** Redis ishlamayotgan bo'lsa 503 qaytaradi. */
    async assertAvailable() {
        await this.run(() => this.client.ping());
    }

    get(key: string) {
        return this.run(() => this.client.get(key));
    }

    /** Kalit yo'q bo'lsagina yozadi. Yozilgan bo'lsa true qaytaradi. */
    async setIfAbsent(key: string, value: string | number, ttlSeconds: number) {
        return (await this.run(() => this.client.set(key, value, 'EX', ttlSeconds, 'NX'))) === 'OK';
    }

    /** Hisoblagichni oshiradi. Muddati shu buyruqning ichida qo'yiladi, shuning uchun kalit abadiy qolib ketmaydi. */
    async increment(key: string, ttlSeconds: number) {
        return Number(await this.run(() => this.client.eval(INCREMENT, 1, key, ttlSeconds)));
    }

    /** Qiymati shu bo'lsagina o'chiradi. O'chirgan bo'lsa true qaytaradi. */
    async deleteIfEquals(key: string, value: string) {
        return Number(await this.run(() => this.client.eval(DELETE_IF_EQUALS, 1, key, value))) === 1;
    }

    del(...keys: string[]) {
        return this.run(() => this.client.del(...keys));
    }

    onModuleDestroy() {
        this.client.disconnect();
    }

    private async run<T>(command: () => Promise<T>): Promise<T> {
        try {
            return await command();
        } catch (error: any) {
            this.logger.error(`Redis: ${error.message}`);
            throw new ServiceUnavailableException('Service is temporarily unavailable');
        }
    }
}
