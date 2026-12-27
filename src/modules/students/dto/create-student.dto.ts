import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { Birthdate, Email, Id, IdList, Password, Text, UzPhone } from '../../../common/dto/validators.js';
import { Gender } from '../../../generated/prisma/enums.js';

export class CreateStudentDto {
    @Text(100, 3)
    fullname: string;

    @UzPhone()
    phone: string;

    @Email()
    email: string;

    @Birthdate()
    birthdate: string;

    @ApiProperty({ enum: Gender })
    @IsEnum(Gender)
    gender: Gender;

    @Password()
    password: string;

    @Id()
    branch_id: number;

    @IsOptional()
    @IdList()
    @ApiProperty({ required: false, type: [Number], example: [1, 2] })
    groupIds?: number[];

    @ApiProperty({ type: 'string', format: 'binary', required: false })
    photo?: unknown;
}
