import { Text } from '../../../common/dto/validators.js';

export class CreateCenterDto {
    @Text(100, 2)
    name: string;
}
