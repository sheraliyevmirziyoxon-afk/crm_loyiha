import { IsDateString, IsEmail, IsEnum, IsNumber, IsPhoneNumber, IsString, MaxLength, MinLength } from "class-validator"
import { Roles } from "../../../generated/prisma/enums.js"
import { ApiProperty } from "@nestjs/swagger"
import { Type } from "class-transformer"

export class CreateStaffDto {
    @ApiProperty()
    @IsString()
    fullname: string

    @ApiProperty()
    @IsEnum(Roles)
    role: Roles

    @ApiProperty()
    @IsPhoneNumber("UZ")
    phone:string

    @ApiProperty()
    @IsDateString()
    birthdate:Date

    @ApiProperty()
    @IsEmail()
    email:string

    @ApiProperty()
    @IsString()
    @MinLength(6)
    @MaxLength(20)
    password:string

    @ApiProperty()
    @Type(() => Number)
    @IsNumber()
    branch_id:number
}
