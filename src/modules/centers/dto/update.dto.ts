import { PartialType } from "@nestjs/swagger";
import { CreateCenterDto } from "./create.dto.js";


export class updateCenterDto extends PartialType(CreateCenterDto){}