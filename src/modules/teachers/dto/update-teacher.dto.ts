import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateTeacherDto } from './create-teacher.dto.js';

/** Guruhlar /groups/:id/teachers orqali o'zgartiriladi. */
export class UpdateTeacherDto extends PartialType(OmitType(CreateTeacherDto, ['groupIds']), {
    skipNullProperties: false,
}) { }
