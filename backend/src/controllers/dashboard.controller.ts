import { Controller, Get, Query } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../decorators/current-user.decorator.js';
import { CurrencyOnlyQuery, PeriodQuery, TopSpendingQuery, TrendQuery } from '../dto/dashboard.dto.js';
import { DashboardService } from '../services/dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('currencies')
  currencies(@CurrentUser() user: AuthUser) {
    return this.dashboard.currencies(user.id);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() query: PeriodQuery) {
    return this.dashboard.summary(user.id, query);
  }

  @Get('spending-by-category')
  spendingByCategory(@CurrentUser() user: AuthUser, @Query() query: PeriodQuery) {
    return this.dashboard.spendingByCategory(user.id, query);
  }

  @Get('monthly-trend')
  monthlyTrend(@CurrentUser() user: AuthUser, @Query() query: TrendQuery) {
    return this.dashboard.monthlyTrend(user.id, query);
  }

  @Get('net-worth')
  netWorth(@CurrentUser() user: AuthUser, @Query() query: TrendQuery) {
    return this.dashboard.netWorth(user.id, query);
  }

  @Get('recurring')
  recurring(@CurrentUser() user: AuthUser, @Query() query: CurrencyOnlyQuery) {
    return this.dashboard.recurring(user.id, query.currency);
  }

  @Get('top-spending')
  topSpending(@CurrentUser() user: AuthUser, @Query() query: TopSpendingQuery) {
    return this.dashboard.topSpending(user.id, query);
  }
}
