import { Body, Controller, Get, HttpCode, Patch, Post, UploadedFile, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { PhotoUpload } from '../../common/upload/photo-upload.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto, ForgetPasswordDto, SendOtpDto } from './dto/password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('login')
    @HttpCode(200)
    login(@Body() payload: LoginDto) {
        return this.authService.login(payload);
    }

    @Post('login/creator')
    @HttpCode(200)
    loginCreator(@Body() payload: LoginDto) {
        return this.authService.loginCreator(payload);
    }

    @Post('send/otp')
    @HttpCode(200)
    sendOtp(@Body() payload: SendOtpDto) {
        return this.authService.sendOtp(payload);
    }

    @Patch('forget/password')
    resetPassword(@Body() payload: ForgetPasswordDto) {
        return this.authService.resetPassword(payload);
    }

    @Auth()
    @Get('me')
    me(@CurrentUser() user: AuthUser) {
        return this.authService.me(user);
    }

    /** Hamma rol o'z profilini shu yerdan yangilaydi. */
    @Auth()
    @PhotoUpload()
    @Patch('me')
    updateMe(
        @Body() payload: UpdateProfileDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.authService.updateMe(payload, user, file?.filename);
    }

    @Auth()
    @Patch('password')
    changePassword(@Body() payload: ChangePasswordDto, @CurrentUser() user: AuthUser) {
        return this.authService.changePassword(payload, user);
    }
}
