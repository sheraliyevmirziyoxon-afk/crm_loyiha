import { OmitType, PartialType } from '@nestjs/swagger';
import { ArrayNotEmpty } from 'class-validator';
import { IdList } from '../../../common/dto/validators.js';
import { CreateGroupDto } from './create-group.dto.js';

export class UpdateGroupDto extends PartialType(OmitType(CreateGroupDto, ['teacherIds', 'studentIds']), {
    skipNullProperties: false,
}) { }

export class AddTeachersDto {
    @IdList()
    @ArrayNotEmpty()
    teacherIds: number[];
}

export class AddStudentsDto {
    @IdList()
    @ArrayNotEmpty()
    studentIds: number[];
}
