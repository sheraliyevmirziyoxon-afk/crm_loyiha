import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsInt, IsNumber, Max, Min } from 'class-validator';
import { IdList, Text } from '../../../common/dto/validators.js';

export class CreateCourseDto {
    @Text(100, 2)
    name: string;

    /** Bitta darsning davomiyligi, daqiqada */
    @ApiProperty({ example: 90, description: 'Bitta dars davomiyligi, daqiqada' })
    @IsInt()
    @Min(15)
    @Max(720)
    duration_minutes: number;

    @ApiProperty({ example: 6 })
    @IsInt()
    @Min(1)
    @Max(60)
    duration_month: number;

    @ApiProperty({ example: 500000 })
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(1_000_000_000)
    price: number;

    @Text(1000)
    description: string;

    @IdList()
    @ArrayNotEmpty()
    branchIds: number[];
}
