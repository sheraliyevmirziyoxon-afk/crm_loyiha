import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty,  IsOptional,  IsString } from "class-validator";

export class CreateCenterDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

}