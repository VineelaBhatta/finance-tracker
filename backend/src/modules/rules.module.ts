import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RulesController } from '../controllers/rules.controller.js';
import { Rule } from '../entities/rule.entity.js';
import { RulesService } from '../services/rules.service.js';
import { CategoriesModule } from './categories.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([Rule]), CategoriesModule],
  controllers: [RulesController],
  providers: [RulesService],
  exports: [RulesService],
})
export class RulesModule {}
