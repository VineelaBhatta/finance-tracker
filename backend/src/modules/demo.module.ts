import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MAINTENANCE_QUEUE } from '../config/queues.js';
import { DemoController } from '../controllers/demo.controller.js';
import { Account } from '../entities/account.entity.js';
import { DemoCleanupScheduler } from '../processors/demo-cleanup.scheduler.js';
import { MaintenanceProcessor } from '../processors/maintenance.processor.js';
import { DemoService } from '../services/demo.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Account]), BullModule.registerQueue({ name: MAINTENANCE_QUEUE })],
  controllers: [DemoController],
  providers: [DemoService, MaintenanceProcessor, DemoCleanupScheduler],
  exports: [DemoService],
})
export class DemoModule {}
