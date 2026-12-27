import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, Max } from 'class-validator';
import { Text } from '../../../common/dto/validators.js';

export class CreateRoomDto {
    @Text(50)
    name: string;

    @ApiProperty({ example: 15 })
    @IsInt()
    @IsPositive()
    @Max(1000)
    capacity: number;
}
