import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Email, GenderField, Text, UzPhone } from '../../../common/dto/validators.js';
import { Gender } from '../../../generated/prisma/enums.js';

class ProfileDto {
    @Text(100, 3)
    fullname: string;

    @UzPhone()
    phone: string;

    @Email()
    email: string;

    @GenderField()
    gender: Gender;

    @ApiProperty({ type: 'string', format: 'binary', required: false })
    photo?: unknown;
}

export class UpdateProfileDto extends PartialType(ProfileDto, { skipNullProperties: false }) {
    @ApiProperty({ required: false, description: 'Telefon yoki email almashtirilganda majburiy' })
    @IsOptional()
    @IsString()
    @MaxLength(64)
    currentPassword?: string;
}
