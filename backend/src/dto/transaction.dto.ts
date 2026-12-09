import { applyDecorators } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { MAX_MINOR_UNITS } from '../entities/money.transformer.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date in YYYY-MM-DD form (rejects e.g. 2026-02-30). */
export const DateOnly = (field: string) =>
  applyDecorators(
    Matches(DATE_ONLY, { message: `${field} must be YYYY-MM-DD` }),
    IsISO8601({ strict: true }, { message: `${field} must be a valid date` }),
  );
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateTransactionDto {
  @IsUUID()
  accountId: string;

  @DateOnly('date')
  date: string;

  /** Signed integer minor units: negative = money out, positive = money in. */
  @IsInt()
  @NotEquals(0)
  @Min(-MAX_MINOR_UNITS)
  @Max(MAX_MINOR_UNITS)
  amount: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  description: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /**
   * Omit (or null) to let the rules choose. A value pins the category manually, and rules
   * will never overwrite it.
   */
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;
}

export class UpdateTransactionDto extends PartialType(CreateTransactionDto) {}

export class ListTransactionsQuery {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  uncategorized?: boolean;

  @IsOptional()
  @DateOnly('from')
  from?: string;

  @IsOptional()
  @DateOnly('to')
  to?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;
}

export class BulkCategorizeDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  transactionIds: string[];

  /** Category to set, or null to clear it. */
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;
}
