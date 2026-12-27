import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { UzPhone } from '../../../common/dto/validators.js';

export class LoginDto {
    @UzPhone()
    phone: string;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @MaxLength(64)
    password: string;
}
