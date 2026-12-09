import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesController } from '../controllers/categories.controller.js';
import { Budget } from '../entities/budget.entity.js';
import { Category } from '../entities/category.entity.js';
import { Rule } from '../entities/rule.entity.js';
import { Transaction } from '../entities/transaction.entity.js';
import { CategoriesService } from '../services/categories.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Category, Rule, Transaction, Budget])],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
