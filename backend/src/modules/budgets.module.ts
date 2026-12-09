import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BudgetsController } from '../controllers/budgets.controller.js';
import { Budget } from '../entities/budget.entity.js';
import { BudgetsService } from '../services/budgets.service.js';
import { CategoriesModule } from './categories.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([Budget]), CategoriesModule],
  controllers: [BudgetsController],
  providers: [BudgetsService],
})
export class BudgetsModule {}
