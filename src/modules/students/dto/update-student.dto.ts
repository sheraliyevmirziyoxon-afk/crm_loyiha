import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateStudentDto } from './create-student.dto.js';

/** Guruhlar /groups/:id/students orqali o'zgartiriladi. */
export class UpdateStudentDto extends PartialType(OmitType(CreateStudentDto, ['groupIds']), {
    skipNullProperties: false,
}) { }
