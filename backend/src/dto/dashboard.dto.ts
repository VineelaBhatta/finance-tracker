import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { DateOnly } from './transaction.dto.js';

const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.toUpperCase() : value);
const CURRENCY = /^[A-Z]{3}$/;

class CurrencyQuery {
  /** ISO code such as INR. Omit to use the currency of your oldest account. Currencies are never mixed. */
  @IsOptional()
  @Transform(upper)
  @Matches(CURRENCY, { message: 'currency must be a 3-letter ISO code, e.g. INR' })
  currency?: string;
}

export class PeriodQuery extends CurrencyQuery {
  @DateOnly('from')
  from: string;

  @DateOnly('to')
  to: string;
}

export class TopSpendingQuery extends PeriodQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit: number = 5;
}

export class TrendQuery extends CurrencyQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  months: number = 12;

  /** The window ends with the month of this date. Defaults to today. */
  @IsOptional()
  @DateOnly('until')
  until?: string;
}

export class CurrencyOnlyQuery extends CurrencyQuery {}
