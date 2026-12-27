import { Text, UzPhone } from '../../../common/dto/validators.js';

export class CreateBranchDto {
    @Text(50, 3)
    name: string;

    @UzPhone()
    phone: string;

    @Text(200, 3)
    address: string;
}
