import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';
import { AMOUNT_MODES, type AmountMode, DATE_FORMATS, type DateFormat } from '../services/statement-parser.js';

/** Validated copy of the mapping sent (as JSON text) alongside the uploaded file. */
export class ColumnMappingDto {
  @IsString()
  @IsNotEmpty()
  dateColumn: string;

  @IsString()
  @IsNotEmpty()
  descriptionColumn: string;

  @IsIn(DATE_FORMATS)
  dateFormat: DateFormat;

  @IsIn(AMOUNT_MODES)
  amountMode: AmountMode;

  @ValidateIf((o: ColumnMappingDto) => o.amountMode === 'single')
  @IsString()
  @IsNotEmpty()
  amountColumn?: string;

  @ValidateIf((o: ColumnMappingDto) => o.amountMode === 'debit_credit')
  @IsString()
  @IsNotEmpty()
  debitColumn?: string;

  @ValidateIf((o: ColumnMappingDto) => o.amountMode === 'debit_credit')
  @IsString()
  @IsNotEmpty()
  creditColumn?: string;

  @IsOptional()
  @IsBoolean()
  invertSign?: boolean;
}

/** Text fields sent alongside the file in the multipart preview request. */
export class PreviewImportFields {
  @IsUUID()
  accountId: string;

  /** JSON text of a ColumnMapping. Omit to just get the headers and a suggested mapping. */
  @IsOptional()
  @IsString()
  mapping?: string;
}

/** Text fields sent alongside the file when confirming an import. */
export class CreateImportFields {
  @IsUUID()
  accountId: string;

  @IsString()
  @IsNotEmpty()
  mapping: string;
}

