import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../decorators/current-user.decorator.js';
import { CreateBudgetDto, ListBudgetsQuery, UpdateBudgetDto } from '../dto/budget.dto.js';
import { BudgetsService } from '../services/budgets.service.js';

@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListBudgetsQuery) {
    return this.budgets.list(user.id, query.month);
  }

  /** Budgets at or past their alert threshold for the current month. Declared before ':id' routes. */
  @Get('alerts')
  alerts(@CurrentUser() user: AuthUser) {
    return this.budgets.alerts(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBudgetDto) {
    return this.budgets.create(user.id, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBudgetDto) {
    return this.budgets.update(user.id, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.budgets.remove(user.id, id);
  }
}
