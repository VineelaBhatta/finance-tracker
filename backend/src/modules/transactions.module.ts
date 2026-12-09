import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionsController } from '../controllers/transactions.controller.js';
import { Transaction } from '../entities/transaction.entity.js';
import { TransactionsService } from '../services/transactions.service.js';
import { AccountsModule } from './accounts.module.js';
import { CategoriesModule } from './categories.module.js';
import { RulesModule } from './rules.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([Transaction]), AccountsModule, CategoriesModule, RulesModule],
  controllers: [TransactionsController],
  providers: [TransactionsService],
})
export class TransactionsModule {}
