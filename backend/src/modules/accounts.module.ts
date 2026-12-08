import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsController } from '../controllers/accounts.controller.js';
import { Account } from '../entities/account.entity.js';
import { Transaction } from '../entities/transaction.entity.js';
import { AccountsService } from '../services/accounts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Account, Transaction])],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
