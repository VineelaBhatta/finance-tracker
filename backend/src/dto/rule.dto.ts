import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { RuleMatchType } from '../entities/rule.entity.js';

export class CreateRuleDto {
  @IsUUID()
  categoryId: string;

  @IsEnum(RuleMatchType)
  matchType: RuleMatchType;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  pattern: string;

  /** Lower number = checked first. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  priority: number = 100;
}

export class UpdateRuleDto extends PartialType(CreateRuleDto) {}
