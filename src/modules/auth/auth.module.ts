import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Module({
    imports: [
        JwtModule.registerAsync({
            global: true,
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
                secret: config.getOrThrow<string>('SECRETKEY'),
                signOptions: { expiresIn: '30m' },
            }),
        }),
        // Parolni terib topishga qarshi: har bir auth route'iga IP bo'yicha limit
        ThrottlerModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => [
                { ttl: 60_000, limit: Number(config.get('AUTH_RATE_LIMIT') || 10) },
            ],
        }),
    ],
    controllers: [AuthController],
    providers: [AuthService],
})
export class AuthModule { }
