import { Global, Module } from '@nestjs/common';
import { BranchAccessService } from './branch-access/branch-access.service.js';
import { EmailService } from './email/email.service.js';
import { RedisService } from './redis/redis.service.js';

@Global()
@Module({
    providers: [BranchAccessService, EmailService, RedisService],
    exports: [BranchAccessService, EmailService, RedisService],
})
export class CommonModule { }
