import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { type AuthUser, CurrentUser } from '../decorators/current-user.decorator.js';
import {
  BulkCategorizeDto,
  CreateTransactionDto,
  ListTransactionsQuery,
  UpdateTransactionDto,
} from '../dto/transaction.dto.js';
import { TransactionsService } from '../services/transactions.service.js';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListTransactionsQuery) {
    return this.transactions.list(user.id, query);
  }

  /** CSV of everything matching the list filters. Declared before ':id' so "export" isn't read as an id. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get('export')
  async export(@CurrentUser() user: AuthUser, @Query() query: ListTransactionsQuery, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="transactions-${new Date().toLocaleDateString('en-CA')}.csv"`);
    return this.transactions.exportCsv(user.id, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.transactions.get(user.id, id);
  }

  @HttpCode(200)
  @Post('bulk-categorize')
  bulkCategorize(@CurrentUser() user: AuthUser, @Body() dto: BulkCategorizeDto) {
    return this.transactions.bulkCategorize(user.id, dto);
  }

  @HttpCode(200)
  @Post('apply-rules')
  applyRules(@CurrentUser() user: AuthUser) {
    return this.transactions.applyRules(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTransactionDto) {
    return this.transactions.create(user.id, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.transactions.update(user.id, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.transactions.remove(user.id, id);
  }
}
