import { ApiProperty } from "@nestjs/swagger"
import { IsArray, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsPhoneNumber, IsString, MaxLength, MinLength } from "class-validator"
import { Gender, Roles } from "../../../generated/prisma/enums.js"
import { Transform, Type } from "class-transformer"

export class CreateTeacherDto {
    @ApiProperty()
    @IsString()
    fullname: string

    @ApiProperty()
    @IsPhoneNumber("UZ")
    phone: string

    @ApiProperty()
    @IsDateString()
    birthdate: Date

    @ApiProperty()
    @IsEnum(Gender)
    gender: Gender

    @ApiProperty()
    @IsEmail()
    email: string

    @ApiProperty()
    @IsString()
    @MinLength(6)
    @MaxLength(20)
    password: string

    @ApiProperty({
        type: [Number],
        required: false,
        example: [1, 2, 3]
    })
    @IsArray()
    @IsOptional()
    @Transform(({ value }) => {
        if (value === undefined || value === null || value === "") {
            return undefined;
        }

        const result = Array.isArray(value)
            ? value
            : String(value).split(",");

        return result.map((item) => Number(String(item).trim()));
    })
    groupIds?: number[]

    @ApiProperty()
    @Type(() => Number)
    @IsNumber()
    branch_id: number
}
