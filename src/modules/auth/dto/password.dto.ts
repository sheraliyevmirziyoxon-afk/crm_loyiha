import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import type { AccountType } from '../../../common/auth/auth-user.js';
import { Password, UzPhone } from '../../../common/dto/validators.js';

const ACCOUNT_TYPES: AccountType[] = ['staff', 'creator'];

export class SendOtpDto {
    @UzPhone()
    phone: string;

    /** Bitta raqam xodimda ham, creator'da ham bo'lishi mumkin, shuning uchun qaysi hisobligi aytiladi. */
    @ApiProperty({ enum: ACCOUNT_TYPES, default: 'staff', required: false })
    @IsIn(ACCOUNT_TYPES)
    type: AccountType = 'staff';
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
