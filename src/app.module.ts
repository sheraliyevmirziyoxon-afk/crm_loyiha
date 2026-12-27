import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './core/database/prisma.module.js';
import { SeederModule } from './core/seed/user.seeder.module.js';
import { CentersModule } from './modules/centers/centers.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { CreatorsModule } from './modules/creators/creators.module.js';
import { RoomsModule } from './modules/rooms/rooms.module.js';
import { CoursesModule } from './modules/courses/courses.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { TeachersModule } from './modules/teachers/teachers.module.js';


export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
        isGlobal:true
    }),
    ServeStaticModule.forRoot({
        rootPath:join(process.cwd(), "src", "uploads"),
        serveRoot:"/uploads"
    }),
    PrismaModule,
    SeederModule,
    AuthModule,
    CentersModule,
    CreatorsModule,
    BranchesModule,
    RoomsModule,
    CoursesModule,
    StaffModule,
    TeachersModule,
    
  ],

})
export class AppModule {}
