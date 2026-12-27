import { Module } from '@nestjs/common';
import { GroupsModule } from '../groups/groups.module.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
    imports: [GroupsModule],
    controllers: [StudentsController],
    providers: [StudentsService],
})
export class StudentsModule { }
