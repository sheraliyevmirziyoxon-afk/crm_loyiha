import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsPhoneNumber, IsString, MinLength } from "class-validator";

export class LoginDto {

    @ApiProperty({example:"+998945080049"})
    @IsPhoneNumber("UZ")
    phone: string;

    @ApiProperty({example:"mirziyoxon0049"})
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    password: string;
}