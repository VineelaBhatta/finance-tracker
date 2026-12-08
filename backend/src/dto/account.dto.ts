import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AccountType } from '../entities/account.entity.js';
import { MAX_MINOR_UNITS } from '../entities/money.transformer.js';

export class CreateAccountDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsEnum(AccountType)
  type: AccountType;

  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code, e.g. INR' })
  currency: string = 'INR';

  /** Integer minor units (paise/cents). */
  @IsOptional()
  @IsInt()
  @Min(-MAX_MINOR_UNITS)
  @Max(MAX_MINOR_UNITS)
  openingBalance: number = 0;
}

// Currency can't change after creation: existing transaction amounts are in its minor units.
export class UpdateAccountDto extends PartialType(OmitType(CreateAccountDto, ['currency'] as const)) {}

export class ListAccountsQuery {
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean;
}
