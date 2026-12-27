import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ServeStaticModule } from '@nestjs/serve-static';
import { CommonModule } from './common/common.module.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';
import { UPLOADS_DIR } from './common/upload/photo-upload.js';
import { PrismaModule } from './core/database/prisma.module.js';
import { SeederModule } from './core/seed/user.seeder.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { CentersModule } from './modules/centers/centers.module.js';
import { CoursesModule } from './modules/courses/courses.module.js';
import { CreatorsModule } from './modules/creators/creators.module.js';
import { GroupsModule } from './modules/groups/groups.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { TeachersModule } from './modules/teachers/teachers.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        ServeStaticModule.forRoot({
            rootPath: UPLOADS_DIR,
            serveRoot: '/uploads',
        }),
        PrismaModule,
        CommonModule,
        SeederModule,
        AuthModule,
        CentersModule,
        CreatorsModule,
        BranchesModule,
        RoomsModule,
        CoursesModule,
        StaffModule,
        TeachersModule,
        StudentsModule,
        GroupsModule,
    ],
    providers: [{ provide: APP_FILTER, useClass: PrismaExceptionFilter }],
})
export class AppModule { }
