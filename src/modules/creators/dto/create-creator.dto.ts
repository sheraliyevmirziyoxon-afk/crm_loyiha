import { Email, GenderField, Password, Text, UzPhone } from '../../../common/dto/validators.js';
import { Gender } from '../../../generated/prisma/enums.js';

export class CreateCreatorDto {
    @Text(100, 3)
    fullname: string;

    @UzPhone()
    phone: string;

    @Email()
    email: string;

    @GenderField()
    gender: Gender;

    @Password()
    password: string;
}
