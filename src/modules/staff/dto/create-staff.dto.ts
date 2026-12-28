import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { Birthdate, Email, GenderField, Id, Password, Text, UzPhone } from '../../../common/dto/validators.js';
import { Gender, Roles } from '../../../generated/prisma/enums.js';

/** superadmin va creator bu yerdan berilmaydi; teacher va student'ning o'z modullari bor. */
const STAFF_ROLES = [Roles.admin] as const;

export class CreateStaffDto {
    @Text(100, 3)
    fullname: string;

    @ApiProperty({ enum: STAFF_ROLES })
    @IsIn(STAFF_ROLES)
    role: (typeof STAFF_ROLES)[number];

    @UzPhone()
    phone: string;

    @Birthdate()
    birthdate: string;

    @GenderField()
    gender: Gender;

    @Email()
    email: string;

    @Password()
    password: string;

    @Id()
    branch_id: number;

    @ApiProperty({ type: 'string', format: 'binary', required: false })
    photo?: unknown;
}
