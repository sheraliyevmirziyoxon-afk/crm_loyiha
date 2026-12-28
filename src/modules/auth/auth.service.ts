import { BadRequestException, Injectable, Logger, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon from 'argon2';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import type { AccountType, AuthUser, TokenPayload } from '../../common/auth/auth-user.js';
import { EmailService } from '../../common/email/email.service.js';
import { RedisService } from '../../common/redis/redis.service.js';
import { removePhoto } from '../../common/upload/photo-upload.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Roles } from '../../generated/prisma/enums.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto, ForgetPasswordDto, SendOtpDto } from './dto/password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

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

    login(payload: LoginDto) {
        return this.loginAs('staff', payload);
    }

    loginCreator(payload: LoginDto) {
        return this.loginAs('creator', payload);
    }

    async me(user: AuthUser) {
        return { success: true, data: await this.loadProfile(this.prisma, user) };
    }

    async updateMe({ currentPassword, ...profile }: UpdateProfileDto, user: AuthUser, photo?: string) {
        const where = { id: user.id };
        const data = {
            fullname: profile.fullname,
            phone: profile.phone,
            email: profile.email,
            gender: profile.gender,
            photo,
        };
        const table = Prisma.raw(user.type === 'creator' ? '"Creators"' : '"Staff"');

        const { updated, oldPhoto } = await this.prisma.$transaction(async (tx) => {
            // Qulf: parallel so'rov o'zgartirgan qiymat eskisi bilan solishtirilmaydi, rasmi ham diskda qolib ketmaydi
            const [current] = await tx.$queryRaw<{ phone: string; email: string | null; photo: string | null; password: string }[]>`
                SELECT phone, email, photo, password FROM ${table} WHERE id = ${user.id} FOR UPDATE`;
            // Telefon - login, email esa parolni tiklash yo'li: o'g'irlangan token bilan hisobni egallab bo'lmasin
            const changed = (profile.phone !== undefined && profile.phone !== current.phone)
                || (profile.email !== undefined && profile.email !== current.email);
            if (changed && !(currentPassword && await argon.verify(current.password, currentPassword))) {
                throw new BadRequestException('Current password is required to change phone or email');
            }
            if (user.type === 'creator') {
                await tx.creators.update({ where, data });
            } else {
                await tx.staff.update({ where, data });
            }
            // Shu yerda o'qiladi: saqlangandan keyingi xato yangi rasmni o'chirtirib yuborardi
            return { updated: await this.loadProfile(tx, user), oldPhoto: current.photo };
        });
        if (photo) {
            await removePhoto(oldPhoto);
        }
        return { success: true, message: 'Profile updated', data: updated };
    }

    async changePassword({ oldPassword, newPassword }: ChangePasswordDto, user: AuthUser) {
        const account = await this.findAccount(user);
        if (!await argon.verify(account.password, oldPassword)) {
            throw new BadRequestException('Old password is wrong');
        }
        await this.setPassword(user, newPassword);
        return { success: true, message: 'Password successfully updated' };
    }

    /** Javob doim bir xil: raqam tizimda bor-yo'qligini bilib bo'lmaydi. */
    async sendOtp({ phone, type }: SendOtpDto) {
        // Hisob qidirilishidan oldin: Redis ishlamasa, bor va yo'q raqam bir xil 503 oladi
        await this.redis.assertAvailable();
        const account = await this.findActive(type, phone);
        const email = account?.email;
        if (account && !email) {
            this.logger.warn(`OTP was not sent: ${type} ${account.id} has no email`);
        }

        if (account && email && await this.canSendOtp(this.otpKey(type, account.id))) {
            const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const key = this.otpKey(type, account.id);
            const hash = this.hashOtp(key, code);

            // NX: kod hali amalda bo'lsa, yangisi yuborilmaydi
            if (await this.redis.setIfAbsent(key, hash, OTP_TTL_SECONDS)) {
                // Kutilmaydi, aks holda javob vaqti raqam borligini bildirib qo'yadi
                this.emailService.sendOtp(email, code).catch(async (error) => {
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

    async resetPassword({ phone, type, code, newPassword }: ForgetPasswordDto) {
        const invalid = () => new BadRequestException('Code is wrong or expired');
        await this.redis.assertAvailable();

        const account = await this.findActive(type, phone);
        if (!account) {
            throw invalid();
        }

        const key = this.otpKey(type, account.id);
        const savedHash = await this.redis.get(key);
        // Urinishlar har bir kod uchun alohida sanaladi
        if (!savedHash || await this.redis.increment(`${key}:attempts:${savedHash}`, OTP_TTL_SECONDS) > OTP_MAX_ATTEMPTS) {
            throw invalid();
        }
        if (!timingSafeEqual(Buffer.from(savedHash), Buffer.from(this.hashOtp(key, code)))) {
            throw invalid();
        }
        // Kod bir marta ishlaydi: ikki parallel so'rovdan faqat bittasi o'chira oladi
        if (!await this.redis.deleteIfEquals(key, savedHash)) {
            throw invalid();
        }

        await this.setPassword({ id: account.id, type }, newPassword);
        return { success: true, message: 'Password successfully updated' };
    }

    private async loginAs(type: AccountType, { phone, password }: LoginDto) {
        const account = await this.findActive(type, phone);
        await this.verifyPassword(account?.password, password);
        return this.loginResult({ id: account!.id, type }, account!.role);
    }

    private findActive(type: AccountType, phone: string) {
        const select = { id: true, email: true, password: true, role: true } as const;
        return type === 'creator'
            ? this.prisma.creators.findFirst({
                where: { phone, status: 'active', center: { status: 'active' } },
                select,
            })
            : this.prisma.staff.findFirst({
                where: {
                    phone,
                    status: 'active',
                    OR: [
                        { role: 'superadmin' },
                        { branch: { status: 'active', center: { status: 'active' } } },
                    ],
                },
                select,
            });
    }

    private loadProfile(db: Prisma.TransactionClient, { id, type }: TokenPayload) {
        return type === 'creator'
            ? db.creators.findUniqueOrThrow({
                where: { id },
                select: {
                    id: true, fullname: true, phone: true, email: true, gender: true, photo: true, role: true, created_at: true,
                    center: { select: { id: true, name: true } },
                },
            })
            : db.staff.findUniqueOrThrow({
                where: { id },
                select: {
                    id: true, fullname: true, phone: true, email: true, gender: true, photo: true, birthdate: true, role: true, created_at: true,
                    branch: { select: { id: true, name: true, center: { select: { id: true, name: true } } } },
                },
            });
    }

    private findAccount({ id, type }: TokenPayload) {
        const args = { where: { id }, select: { password: true } } as const;
        return type === 'creator'
            ? this.prisma.creators.findUniqueOrThrow(args)
            : this.prisma.staff.findUniqueOrThrow(args);
    }

    private async setPassword({ id, type }: TokenPayload, newPassword: string) {
        const args = { where: { id }, data: { password: await argon.hash(newPassword) } };
        if (type === 'creator') {
            await this.prisma.creators.update(args);
        } else {
            await this.prisma.staff.update(args);
        }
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

    private otpKey(type: AccountType, id: number) {
        return `otp:${type}:${id}`;
    }

    private async canSendOtp(key: string) {
        if (await this.redis.get(key)) {
            return false;
        }
        return await this.redis.increment(`${key}:hourly`, 3600) <= OTP_MAX_PER_HOUR;
    }

    private hashOtp(key: string, code: string) {
        return createHmac('sha256', this.config.getOrThrow<string>('SECRETKEY'))
            .update(`${key}:${code}`)
            .digest('hex');
    }
}
