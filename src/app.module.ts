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


export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
        isGlobal:true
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
    
  ],

})
export class AppModule {}
