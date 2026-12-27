import { PartialType } from '@nestjs/swagger';
import { CreateCreatorDto } from './create-creator.dto.js';

export class UpdateCreatorDto extends PartialType(CreateCreatorDto, { skipNullProperties: false }) { }
