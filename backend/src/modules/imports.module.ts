import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IMPORT_QUEUE } from '../config/queues.js';
import { ImportsController } from '../controllers/imports.controller.js';
import { Import } from '../entities/import.entity.js';
import { Transaction } from '../entities/transaction.entity.js';
import { ImportProcessor } from '../processors/import.processor.js';
import { ImportsService } from '../services/imports.service.js';
import { AccountsModule } from './accounts.module.js';
import { RulesModule } from './rules.module.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: IMPORT_QUEUE }),
    TypeOrmModule.forFeature([Import, Transaction]),
    AccountsModule,
    RulesModule,
  ],
  controllers: [ImportsController],
  providers: [ImportsService, ImportProcessor],
})
export class ImportsModule {}
