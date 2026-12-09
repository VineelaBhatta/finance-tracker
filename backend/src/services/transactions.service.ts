import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository, type SelectQueryBuilder } from 'typeorm';
import type {
  BulkCategorizeDto,
  CreateTransactionDto,
  ListTransactionsQuery,
  UpdateTransactionDto,
} from '../dto/transaction.dto.js';
import { CategorySource, Transaction } from '../entities/transaction.entity.js';
import { AccountsService } from './accounts.service.js';
import { formatMinor, toCsv } from './csv-export.js';
import { minorDigits } from './statement-parser.js';
import { CategoriesService } from './categories.service.js';
import { RulesService } from './rules.service.js';
import { findMatchingRule } from './rule-engine.js';

export interface TransactionView {
  id: string;
  accountId: string;
  categoryId: string | null;
  categorySource: CategorySource | null;
  date: string;
  amount: number;
  description: string;
  notes: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const CHUNK = 1000;
const EXPORT_LIMIT = 50_000;

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
    private readonly accounts: AccountsService,
    private readonly categories: CategoriesService,
    private readonly rules: RulesService,
  ) {}

  async list(userId: string, query: ListTransactionsQuery): Promise<Page<TransactionView>> {
    const { page, pageSize } = query;
    const [rows, total] = await this.filtered(userId, query)
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { items: rows.map(toView), total, page, pageSize };
  }

  /** Every transaction matching the same filters as the list (not paginated), as a spreadsheet-safe CSV. */
  async exportCsv(userId: string, query: ListTransactionsQuery): Promise<string> {
    const rows = await this.filtered(userId, query)
      .leftJoinAndSelect('t.account', 'account')
      .leftJoinAndSelect('t.category', 'category')
      .take(EXPORT_LIMIT)
      .getMany();
    return toCsv(
      ['Date', 'Account', 'Description', 'Category', 'Amount', 'Currency', 'Notes'],
      rows.map((t) => [
        t.date,
        t.account.name,
        t.description,
        t.category?.name ?? '',
        { number: formatMinor(t.amount, minorDigits(t.account.currency)) },
        t.account.currency,
        t.notes ?? '',
      ]),
    );
  }

  /** Query builder with the user's scope and every filter applied, newest first. */
  private filtered(userId: string, query: ListTransactionsQuery): SelectQueryBuilder<Transaction> {
    const { accountId, categoryId, uncategorized, from, to, q } = query;
    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.userId = :userId', { userId })
      .orderBy('t.date', 'DESC')
      .addOrderBy('t.createdAt', 'DESC');

    if (accountId) qb.andWhere('t.accountId = :accountId', { accountId });
    if (uncategorized) qb.andWhere('t.categoryId IS NULL');
    else if (categoryId) qb.andWhere('t.categoryId = :categoryId', { categoryId });
    if (from) qb.andWhere('t.date >= :from', { from });
    if (to) qb.andWhere('t.date <= :to', { to });
    if (q) {
      // Escape LIKE wildcards so user input is matched literally.
      const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      qb.andWhere('t.description ILIKE :q', { q: `%${escaped}%` });
    }
    return qb;
  }

  async get(userId: string, id: string): Promise<TransactionView> {
    return toView(await this.findOwned(userId, id));
  }

  async create(userId: string, dto: CreateTransactionDto): Promise<TransactionView> {
    const account = await this.accounts.findOwned(userId, dto.accountId);
    if (account.archivedAt) throw new BadRequestException('Account is archived');

    const tx = this.transactions.create({
      userId,
      accountId: dto.accountId,
      date: dto.date,
      amount: dto.amount,
      description: dto.description,
      notes: dto.notes ?? null,
      categoryId: null,
      categorySource: null,
    });
    if (dto.categoryId) {
      await this.categories.findOwned(userId, dto.categoryId);
      tx.categoryId = dto.categoryId;
      tx.categorySource = CategorySource.MANUAL;
    } else {
      await this.autoCategorise(userId, tx);
    }
    return toView(await this.transactions.save(tx));
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto): Promise<TransactionView> {
    const tx = await this.findOwned(userId, id);
    if (dto.accountId && dto.accountId !== tx.accountId) {
      const target = await this.accounts.findOwned(userId, dto.accountId);
      if (target.archivedAt) throw new BadRequestException('Account is archived');
      tx.accountId = dto.accountId;
    }
    const descriptionChanged = dto.description !== undefined && dto.description !== tx.description;
    if (dto.date !== undefined) tx.date = dto.date;
    if (dto.amount !== undefined) tx.amount = dto.amount;
    if (dto.description !== undefined) tx.description = dto.description;
    if (dto.notes !== undefined) tx.notes = dto.notes;

    if (dto.categoryId) {
      await this.categories.findOwned(userId, dto.categoryId);
      tx.categoryId = dto.categoryId;
      tx.categorySource = CategorySource.MANUAL;
    } else if (dto.categoryId === null) {
      // "Auto": drop the manual choice and let the rules decide again.
      await this.autoCategorise(userId, tx);
    } else if (descriptionChanged && tx.categorySource !== CategorySource.MANUAL) {
      await this.autoCategorise(userId, tx);
    }
    return toView(await this.transactions.save(tx));
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.transactions.remove(await this.findOwned(userId, id));
  }

  /** Sets (or clears, with null) the category on many transactions at once. Counts as a manual choice. */
  async bulkCategorize(userId: string, dto: BulkCategorizeDto): Promise<{ updated: number }> {
    const categoryId = dto.categoryId ?? null;
    if (categoryId) await this.categories.findOwned(userId, categoryId);
    const result = await this.transactions.update(
      { userId, id: In(dto.transactionIds) },
      { categoryId, categorySource: categoryId ? CategorySource.MANUAL : null },
    );
    return { updated: result.affected ?? 0 };
  }

  /**
   * Re-runs the rules over every transaction that is uncategorised or was categorised by a rule.
   * Manually categorised transactions are never touched.
   */
  async applyRules(userId: string): Promise<{ updated: number }> {
    const [rules, candidates] = await Promise.all([
      this.rules.listForUser(userId),
      this.transactions.find({
        where: [
          { userId, categoryId: IsNull() },
          { userId, categorySource: CategorySource.RULE },
        ],
      }),
    ]);

    const byCategory = new Map<string | null, string[]>();
    for (const tx of candidates) {
      const next = findMatchingRule(tx.description, rules)?.categoryId ?? null;
      if (next === tx.categoryId) continue;
      byCategory.set(next, [...(byCategory.get(next) ?? []), tx.id]);
    }

    let updated = 0;
    for (const [categoryId, ids] of byCategory) {
      for (let i = 0; i < ids.length; i += CHUNK) {
        const result = await this.transactions.update(
          { userId, id: In(ids.slice(i, i + CHUNK)) },
          { categoryId, categorySource: categoryId ? CategorySource.RULE : null },
        );
        updated += result.affected ?? 0;
      }
    }
    return { updated };
  }

  private async autoCategorise(userId: string, tx: Transaction) {
    const rule = findMatchingRule(tx.description, await this.rules.listForUser(userId));
    tx.categoryId = rule?.categoryId ?? null;
    tx.categorySource = rule ? CategorySource.RULE : null;
  }

  private async findOwned(userId: string, id: string) {
    const tx = await this.transactions.findOneBy({ id, userId });
    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }
}

const toView = (t: Transaction): TransactionView => ({
  id: t.id,
  accountId: t.accountId,
  categoryId: t.categoryId,
  categorySource: t.categorySource,
  date: t.date,
  amount: t.amount,
  description: t.description,
  notes: t.notes,
});
