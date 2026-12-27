import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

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

    get(key: string) {
        return this.run(() => this.client.get(key));
    }

    set(key: string, value: string | number, ttlSeconds: number) {
        return this.run(() => this.client.set(key, value, 'EX', ttlSeconds));
    }

    /** Kalit yo'q bo'lsagina yozadi. Yozilgan bo'lsa true qaytaradi. */
    async setIfAbsent(key: string, value: string | number, ttlSeconds: number) {
        return (await this.run(() => this.client.set(key, value, 'EX', ttlSeconds, 'NX'))) === 'OK';
    }

    increment(key: string) {
        return this.run(() => this.client.incr(key));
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
