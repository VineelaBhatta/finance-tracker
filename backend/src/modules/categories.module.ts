import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesController } from '../controllers/categories.controller.js';
import { Category } from '../entities/category.entity.js';
import { Rule } from '../entities/rule.entity.js';
import { Transaction } from '../entities/transaction.entity.js';
import { CategoriesService } from '../services/categories.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Category, Rule, Transaction])],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
