import { Password, Text, UzPhone } from '../../../common/dto/validators.js';

export class CreateCreatorDto {
    @Text(100, 3)
    fullname: string;

    @UzPhone()
    phone: string;

    @Password()
    password: string;
}
