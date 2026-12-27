import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { Password, UzPhone } from '../../../common/dto/validators.js';

export class SendOtpDto {
    @UzPhone()
    phone: string;
}

export class ForgetPasswordDto extends SendOtpDto {
    @ApiProperty({ example: '123456' })
    @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
    @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
    code: string;

    @Password()
    newPassword: string;
}

export class ChangePasswordDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @MaxLength(64)
    oldPassword: string;

    @Password()
    newPassword: string;
}
