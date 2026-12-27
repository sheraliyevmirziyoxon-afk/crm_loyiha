import { BadRequestException, Injectable, Logger, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon from 'argon2';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import type { AuthUser, TokenPayload } from '../../common/auth/auth-user.js';
import { EmailService } from '../../common/email/email.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Roles } from '../../generated/prisma/enums.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto, ForgetPasswordDto, SendOtpDto } from './dto/password.dto.js';

const OTP_TTL_SECONDS = 120;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;

@Injectable()
export class AuthService implements OnModuleInit {
    private readonly logger = new Logger(AuthService.name);
    private dummyHash: string;

    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
        private emailService: EmailService,
        private redis: RedisService,
        private config: ConfigService,
    ) { }

    async onModuleInit() {
        this.dummyHash = await argon.hash('unknown-account');
    }

    async login({ phone, password }: LoginDto) {
        const staff = await this.findActiveStaff(phone);
        await this.verifyPassword(staff?.password, password);
        return this.loginResult({ id: staff!.id, type: 'staff' }, staff!.role);
    }

    async loginCreator({ phone, password }: LoginDto) {
        const creator = await this.prisma.creators.findFirst({
            where: { phone, status: 'active', center: { status: 'active' } },
        });
        await this.verifyPassword(creator?.password, password);
        return this.loginResult({ id: creator!.id, type: 'creator' }, creator!.role);
    }

    async me(user: AuthUser) {
        const data = user.type === 'creator'
            ? await this.prisma.creators.findUniqueOrThrow({
                where: { id: user.id },
                select: {
                    id: true, fullname: true, phone: true, role: true, created_at: true,
                    center: { select: { id: true, name: true } },
                },
            })
            : await this.prisma.staff.findUniqueOrThrow({
                where: { id: user.id },
                select: {
                    id: true, fullname: true, phone: true, email: true, photo: true, birthdate: true, role: true, created_at: true,
                    branch: { select: { id: true, name: true, center: { select: { id: true, name: true } } } },
                },
            });
        return { success: true, data };
    }

    async changePassword({ oldPassword, newPassword }: ChangePasswordDto, user: AuthUser) {
        const where = { id: user.id };
        const account = user.type === 'creator'
            ? await this.prisma.creators.findUniqueOrThrow({ where })
            : await this.prisma.staff.findUniqueOrThrow({ where });

        if (!await argon.verify(account.password, oldPassword)) {
            throw new BadRequestException('Old password is wrong');
        }

        const data = { password: await argon.hash(newPassword) };
        if (user.type === 'creator') {
            await this.prisma.creators.update({ where, data });
        } else {
            await this.prisma.staff.update({ where, data });
        }
        return { success: true, message: 'Password successfully updated' };
    }

    /** Javob doim bir xil: raqam tizimda bor-yo'qligini bilib bo'lmaydi. */
    async sendOtp({ phone }: SendOtpDto) {
        // Hisob qidirilishidan oldin: Redis ishlamasa, bor va yo'q raqam bir xil 503 oladi
        await this.redis.assertAvailable();
        const staff = await this.findActiveStaff(phone);

        if (staff && await this.canSendOtp(staff.id)) {
            const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const key = this.otpKey(staff.id);
            const hash = this.hashOtp(staff.id, code);

            // NX: kod hali amalda bo'lsa, yangisi yuborilmaydi
            if (await this.redis.setIfAbsent(key, hash, OTP_TTL_SECONDS)) {
                // Kutilmaydi, aks holda javob vaqti raqam borligini bildirib qo'yadi
                this.emailService.sendOtp(staff.email, code).catch(async (error) => {
                    this.logger.error(`OTP email failed: ${error.message}`);
                    // Xat kech qaytgan bo'lsa, o'rnida yangi kod turgan bo'lishi mumkin: unga tegilmaydi
                    await this.redis.deleteIfEquals(key, hash).catch(() => undefined);
                });
            }
        }

        return {
            success: true,
            message: `If the phone is registered, a code was sent to its email. It is valid for ${OTP_TTL_SECONDS} seconds`,
        };
    }

    async resetPassword({ phone, code, newPassword }: ForgetPasswordDto) {
        const invalid = () => new BadRequestException('Code is wrong or expired');
        await this.redis.assertAvailable();

        const staff = await this.findActiveStaff(phone);
        if (!staff) {
            throw invalid();
        }

        const key = this.otpKey(staff.id);
        const savedHash = await this.redis.get(key);
        // Urinishlar har bir kod uchun alohida sanaladi
        if (!savedHash || await this.redis.increment(`${key}:attempts:${savedHash}`, OTP_TTL_SECONDS) > OTP_MAX_ATTEMPTS) {
            throw invalid();
        }
        if (!timingSafeEqual(Buffer.from(savedHash), Buffer.from(this.hashOtp(staff.id, code)))) {
            throw invalid();
        }
        // Kod bir marta ishlaydi: ikki parallel so'rovdan faqat bittasi o'chira oladi
        if (!await this.redis.deleteIfEquals(key, savedHash)) {
            throw invalid();
        }

        await this.prisma.staff.update({
            where: { id: staff.id },
            data: { password: await argon.hash(newPassword) },
        });
        return { success: true, message: 'Password successfully updated' };
    }

    private findActiveStaff(phone: string) {
        return this.prisma.staff.findFirst({
            where: {
                phone,
                status: 'active',
                OR: [
                    { role: 'superadmin' },
                    { branch: { status: 'active', center: { status: 'active' } } },
                ],
            },
        });
    }

    /** Hisob topilmasa ham hash tekshiriladi, shunda javob vaqti farq qilmaydi. */
    private async verifyPassword(hash: string | undefined, password: string) {
        const matches = await argon.verify(hash ?? this.dummyHash, password);
        if (!hash || !matches) {
            throw new UnauthorizedException('Phone or password is wrong');
        }
    }

    private loginResult(payload: TokenPayload, role: Roles) {
        return {
            success: true,
            message: 'You are logged in',
            role,
            accessToken: this.jwtService.sign(payload),
        };
    }

    private otpKey(staffId: number) {
        return `otp:${staffId}`;
    }

    private async canSendOtp(staffId: number) {
        const key = this.otpKey(staffId);
        if (await this.redis.get(key)) {
            return false;
        }
        return await this.redis.increment(`${key}:hourly`, 3600) <= OTP_MAX_PER_HOUR;
    }

    private hashOtp(staffId: number, code: string) {
        return createHmac('sha256', this.config.getOrThrow<string>('SECRETKEY'))
            .update(`${staffId}:${code}`)
            .digest('hex');
    }
}
