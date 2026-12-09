import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { MAX_MINOR_UNITS } from '../entities/money.transformer.js';

export class CreateBudgetDto {
  /** Omit or null for an overall budget covering all spending. */
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code, e.g. INR' })
  currency: string = 'INR';

  /** Monthly limit in integer minor units (paise/cents). */
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR_UNITS)
  amount: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  alertThreshold: number = 80;
}

// What a budget covers can't change after creation: delete it and make a new one.
export class UpdateBudgetDto extends PartialType(OmitType(CreateBudgetDto, ['categoryId', 'currency'] as const)) {}

export class ListBudgetsQuery {
  /** 'YYYY-MM'. Defaults to the current month. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be YYYY-MM' })
  month?: string;
}
