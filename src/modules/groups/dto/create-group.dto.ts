import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsEnum, IsOptional, Matches } from 'class-validator';
import { CalendarDate, Id, IdList, Text } from '../../../common/dto/validators.js';
import { Weekdays } from '../../../generated/prisma/enums.js';

/** Filial alohida yuborilmaydi: u xonadan aniqlanadi. */
export class CreateGroupDto {
    @Text(50, 2)
    name: string;

    @Id()
    course_id: number;

    @Id()
    room_id: number;

    @ApiProperty({ enum: Weekdays, isArray: true, example: ['monday', 'wednesday', 'friday'] })
    @IsArray()
    @ArrayNotEmpty()
    @ArrayUnique()
    @IsEnum(Weekdays, { each: true })
    week_days: Weekdays[];

    @ApiProperty({ example: '14:00' })
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'start_time must be in HH:mm format' })
    start_time: string;

    @CalendarDate()
    start_date: string;

    @IsOptional()
    @IdList()
    @ApiProperty({ required: false, type: [Number], example: [1] })
    teacherIds?: number[];

    @IsOptional()
    @IdList()
    @ApiProperty({ required: false, type: [Number], example: [1, 2] })
    studentIds?: number[];
}
