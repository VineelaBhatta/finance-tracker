import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { Queue } from 'bullmq';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Repository } from 'typeorm';
import { IMPORT_QUEUE, type ImportJobData } from '../config/queues.js';
import { ColumnMappingDto } from '../dto/import.dto.js';
import { Import, ImportStatus } from '../entities/import.entity.js';
import { Transaction } from '../entities/transaction.entity.js';
import { AccountsService } from './accounts.service.js';
import { readCsv } from './csv-reader.js';
import { type ColumnMapping, guessMapping, minorDigits, parseRows } from './statement-parser.js';

export interface ImportView {
  id: string;
  accountId: string;
  filename: string;
  status: ImportStatus;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  errorCount: number;
  errors: Import['errors'];
  failureReason: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

@Injectable()
export class ImportsService {
  constructor(
    @InjectRepository(Import) private readonly imports: Repository<Import>,
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
    @InjectQueue(IMPORT_QUEUE) private readonly queue: Queue<ImportJobData>,
    private readonly accounts: AccountsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Step 1/2 of the wizard: reads the file and, if a mapping is given, shows exactly how the first rows
   * would be imported. Nothing is saved, so the server keeps no state between wizard steps.
   */
  async preview(userId: string, file: Express.Multer.File | undefined, accountId: string, mappingJson?: string) {
    this.assertCsv(file);
    const account = await this.accounts.findOwned(userId, accountId);
    const { headers, records } = readCsv(file.buffer);

    const suggestedMapping = guessMapping(headers, records.slice(0, 20));
    const preview = {
      headers,
      rowCount: records.length,
      sample: records.slice(0, 5),
      suggestedMapping,
      parsed: undefined as undefined | { rows: object[]; errors: object[]; validCount: number; errorCount: number },
    };
    if (mappingJson) {
      const mapping = this.parseMapping(mappingJson, headers);
      const { rows, errors } = parseRows(records, mapping, minorDigits(account.currency));
      preview.parsed = {
        rows: rows.slice(0, 10),
        errors: errors.slice(0, 10),
        validCount: rows.length,
        errorCount: errors.length,
      };
    }
    return preview;
  }

  /** Step 2/2: stores the file, records the import and queues the background job. */
  async create(userId: string, file: Express.Multer.File | undefined, accountId: string, mappingJson: string) {
    this.assertCsv(file);
    const account = await this.accounts.findOwned(userId, accountId);
    if (account.archivedAt) throw new BadRequestException('Account is archived');

    const { headers, records } = readCsv(file.buffer);
    const mapping = this.parseMapping(mappingJson, headers);
    const { rows, errors } = parseRows(records, mapping, minorDigits(account.currency));
    if (rows.length === 0) {
      throw new BadRequestException(`No valid rows to import. First problem: ${errors[0]?.message ?? 'unknown'}`);
    }

    const record = await this.imports.save(
      this.imports.create({
        userId,
        accountId,
        filename: file.originalname.slice(0, 255),
        status: ImportStatus.PENDING,
        mapping,
        totalRows: records.length,
        errors: [],
        failureReason: null,
        completedAt: null,
      }),
    );

    const path = this.filePath(record.id);
    try {
      await mkdir(this.uploadDir(), { recursive: true });
      await writeFile(path, file.buffer, { mode: 0o600 });
      await this.queue.add('import', { importId: record.id }, { attempts: 1, removeOnComplete: 100, removeOnFail: 100 });
    } catch (err) {
      await unlink(path).catch(() => undefined);
      await this.imports.update(record.id, {
        status: ImportStatus.FAILED,
        failureReason: 'Could not queue the import. Please try again.',
        completedAt: new Date(),
      });
      throw err;
    }
    return toView(record);
  }

  async list(userId: string): Promise<ImportView[]> {
    const rows = await this.imports.find({ where: { userId }, order: { createdAt: 'DESC' }, take: 50 });
    return rows.map(toView);
  }

  async get(userId: string, id: string): Promise<ImportView> {
    return toView(await this.findOwned(userId, id));
  }

  /** Deletes exactly the transactions this import created. Anything edited since is removed with it. */
  async rollback(userId: string, id: string): Promise<{ deleted: number }> {
    const record = await this.findOwned(userId, id);
    if (record.status !== ImportStatus.COMPLETED) {
      throw new ConflictException('Only a completed import can be rolled back');
    }
    return this.imports.manager.transaction(async (manager) => {
      const result = await manager.delete(Transaction, { importId: id, userId });
      await manager.update(Import, { id }, { status: ImportStatus.ROLLED_BACK });
      return { deleted: result.affected ?? 0 };
    });
  }

  filePath(importId: string) {
    return join(this.uploadDir(), `${importId}.csv`);
  }

  private uploadDir() {
    return this.config.getOrThrow<string>('UPLOAD_DIR');
  }

  private async findOwned(userId: string, id: string) {
    const record = await this.imports.findOneBy({ id, userId });
    if (!record) throw new NotFoundException('Import not found');
    return record;
  }

  private assertCsv(file: Express.Multer.File | undefined): asserts file is Express.Multer.File {
    if (!file) throw new BadRequestException('Attach a CSV file in the "file" field');
    if (!/\.csv$/i.test(file.originalname)) throw new BadRequestException('Only .csv files are supported');
  }

  /** Parses and validates the mapping JSON, and checks every named column exists in the file. */
  private parseMapping(json: string, headers: string[]): ColumnMapping {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new BadRequestException('mapping must be valid JSON');
    }
    const dto = plainToInstance(ColumnMappingDto, raw);
    const problems = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
    if (problems.length > 0) {
      throw new BadRequestException(problems.flatMap((p) => Object.values(p.constraints ?? {})));
    }
    const named = [dto.dateColumn, dto.descriptionColumn, dto.amountColumn, dto.debitColumn, dto.creditColumn];
    const missing = named.filter((c): c is string => !!c && !headers.includes(c));
    if (missing.length > 0) throw new BadRequestException(`Columns not found in the file: ${missing.join(', ')}`);
    return dto;
  }
}

const toView = (i: Import): ImportView => ({
  id: i.id,
  accountId: i.accountId,
  filename: i.filename,
  status: i.status,
  totalRows: i.totalRows,
  importedCount: i.importedCount,
  duplicateCount: i.duplicateCount,
  errorCount: i.errorCount,
  errors: i.errors,
  failureReason: i.failureReason,
  createdAt: i.createdAt,
  completedAt: i.completedAt,
});
