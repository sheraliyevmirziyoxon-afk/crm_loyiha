import { PartialType } from '@nestjs/swagger';
import { CreateCenterDto } from './create.dto.js';

export class UpdateCenterDto extends PartialType(CreateCenterDto, { skipNullProperties: false }) { }
