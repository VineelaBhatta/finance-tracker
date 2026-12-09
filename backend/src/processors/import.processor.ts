import { readFile, unlink } from 'node:fs/promises';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Job } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import { IMPORT_QUEUE, type ImportJobData } from '../config/queues.js';
import { Import, ImportStatus } from '../entities/import.entity.js';
import { CategorySource, Transaction } from '../entities/transaction.entity.js';
import { AccountsService } from '../services/accounts.service.js';
import { readCsv } from '../services/csv-reader.js';
import { ImportsService } from '../services/imports.service.js';
import { findMatchingRule } from '../services/rule-engine.js';
import { RulesService } from '../services/rules.service.js';
import { type ColumnMapping, minorDigits, parseRows, withHashes } from '../services/statement-parser.js';

const BATCH = 500;
const MAX_STORED_ERRORS = 100;

/**
 * Runs in the background (BullMQ worker). All inserts happen in ONE database transaction, so an import
 * either lands completely or not at all. Re-running the same file is safe: rows whose hash already exists
 * are skipped by the unique index.
 */
@Processor(IMPORT_QUEUE)
export class ImportProcessor extends WorkerHost {
  private readonly logger = new Logger(ImportProcessor.name);

  constructor(
    @InjectRepository(Import) private readonly imports: Repository<Import>,
    private readonly dataSource: DataSource,
    private readonly importsService: ImportsService,
    private readonly accounts: AccountsService,
    private readonly rules: RulesService,
  ) {
    super();
  }

  async process(job: Job<ImportJobData>): Promise<void> {
    const { importId } = job.data;
    const record = await this.imports.findOneBy({ id: importId });
    if (!record || record.status === ImportStatus.ROLLED_BACK) return;

    await this.imports.update(importId, { status: ImportStatus.PROCESSING, failureReason: null });
    const path = this.importsService.filePath(importId);
    try {
      const account = await this.accounts.findOwned(record.userId, record.accountId);
      const { records } = readCsv(await readFile(path));
      const { rows, errors } = parseRows(records, record.mapping as ColumnMapping, minorDigits(account.currency));

      const rules = await this.rules.listForUser(record.userId);
      const values = withHashes(record.accountId, rows).map((row) => {
        const rule = findMatchingRule(row.description, rules);
        return {
          userId: record.userId,
          accountId: record.accountId,
          date: row.date,
          amount: row.amount,
          description: row.description,
          notes: null,
          categoryId: rule?.categoryId ?? null,
          categorySource: rule ? CategorySource.RULE : null,
          importId,
          dedupeHash: row.hash,
        };
      });

      let imported = 0;
      await this.dataSource.transaction(async (manager) => {
        for (let i = 0; i < values.length; i += BATCH) {
          const result = await manager
            .createQueryBuilder()
            .insert()
            .into(Transaction)
            .values(values.slice(i, i + BATCH))
            .orIgnore() // ON CONFLICT DO NOTHING: rows already imported are skipped
            .returning('id')
            .execute();
          imported += result.raw.length;
          await this.imports.update(importId, { importedCount: imported }); // progress for the UI
        }
      });

      await this.imports.update(importId, {
        status: ImportStatus.COMPLETED,
        importedCount: imported,
        duplicateCount: values.length - imported,
        errorCount: errors.length,
        errors: errors.slice(0, MAX_STORED_ERRORS),
        completedAt: new Date(),
      });
    } catch (err) {
      this.logger.error(`Import ${importId} failed`, err instanceof Error ? err.stack : String(err));
      await this.imports.update(importId, {
        status: ImportStatus.FAILED,
        importedCount: 0,
        failureReason: err instanceof Error ? err.message : 'Unexpected error',
        completedAt: new Date(),
      });
    } finally {
      // Bank statements are sensitive: don't keep the file once the job is done.
      await unlink(path).catch(() => undefined);
    }
  }
}
