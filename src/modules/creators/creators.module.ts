import { Module } from '@nestjs/common';
import { CreatorsService } from './creators.service.js';
import { CreatorsController } from './creators.controller.js';

@Module({
  controllers: [CreatorsController],
  providers: [CreatorsService],
})
export class CreatorsModule {}
