import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import argon from 'argon2';
import { isEmail, isPhoneNumber, length } from 'class-validator';
import { normalizePhone } from '../../common/dto/validators.js';
import { Gender } from '../../generated/prisma/enums.js';
import { PrismaService } from '../database/prisma.service.js';

/** Superadmin yo'q bo'lsa, uni .env dagi ma'lumotlar bilan yaratadi. */
@Injectable()
export class UserSeeder implements OnModuleInit {
    private readonly logger = new Logger(UserSeeder.name);

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
    ) { }

    async onModuleInit() {
        const superadmin = await this.prisma.staff.findFirst({ where: { role: 'superadmin' } });
        if (superadmin) {
            this.logger.log('Superadmin already exists, SUPERADMIN_* values in .env are not used');
            return;
        }

        const phone = this.config.get<string>('SUPERADMIN_PHONE');
        const password = this.config.get<string>('SUPERADMIN_PASSWORD');
        const email = this.config.get<string>('SUPERADMIN_EMAIL');
        if (!phone || !password || !email) {
            this.logger.warn('Superadmin was not created: set SUPERADMIN_PHONE, SUPERADMIN_PASSWORD and SUPERADMIN_EMAIL in .env');
            return;
        }

        const gender = this.config.get<Gender>('SUPERADMIN_GENDER') || undefined;
        if (gender && !(gender in Gender)) {
            throw new Error('Check .env: SUPERADMIN_GENDER must be male or female');
        }
        const normalizedPhone = normalizePhone(phone) as string;
        // Login shu qoidalarni talab qiladi: noto'g'ri qiymat bilan yaratilgan superadmin tizimga kira olmaydi
        if (!isPhoneNumber(normalizedPhone, 'UZ') || !isEmail(email) || !length(password, 8, 64)) {
            throw new Error('Check .env: SUPERADMIN_PHONE must be an Uzbek number, SUPERADMIN_EMAIL a valid email and SUPERADMIN_PASSWORD 8 to 64 characters');
        }

        await this.prisma.staff.create({
            data: {
                fullname: this.config.get<string>('SUPERADMIN_FULLNAME') || 'Superadmin',
                phone: normalizedPhone,
                email: email.toLowerCase(),
                password: await argon.hash(password),
                gender,
                role: 'superadmin',
                birthdate: new Date('2000-01-01'),
            },
        });
        this.logger.log('Superadmin created');
    }
}
