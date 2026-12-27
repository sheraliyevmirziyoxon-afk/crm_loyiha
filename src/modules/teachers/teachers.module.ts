import { Module } from '@nestjs/common';
import { GroupsModule } from '../groups/groups.module.js';
import { TeachersController } from './teachers.controller.js';
import { TeachersService } from './teachers.service.js';

@Module({
    imports: [GroupsModule],
    controllers: [TeachersController],
    providers: [TeachersService],
})
export class TeachersModule { }
