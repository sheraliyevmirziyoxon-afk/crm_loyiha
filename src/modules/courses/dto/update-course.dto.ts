import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateCourseDto } from './create-course.dto.js';

export class UpdateCourseDto extends PartialType(OmitType(CreateCourseDto, ['branchIds']), {
    skipNullProperties: false,
}) { }
