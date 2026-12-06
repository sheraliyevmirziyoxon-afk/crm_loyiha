import { Module } from '@nestjs/common';
import { CentersService } from './centers.service.js';
import { CentersController } from './centers.controller.js';

@Module({
  providers: [CentersService],
  controllers: [CentersController]
})
export class CentersModule {}
