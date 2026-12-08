import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  CreateTransactionDto,
  ListTransactionsQuery,
  UpdateTransactionDto,
} from '../dto/transaction.dto.js';
import { Transaction } from '../entities/transaction.entity.js';
import { AccountsService } from './accounts.service.js';

export interface TransactionView {
  id: string;
  accountId: string;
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

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
    private readonly accounts: AccountsService,
  ) {}

  async list(userId: string, query: ListTransactionsQuery): Promise<Page<TransactionView>> {
    const { accountId, from, to, q, page, pageSize } = query;
    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.userId = :userId', { userId })
      .orderBy('t.date', 'DESC')
      .addOrderBy('t.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (accountId) qb.andWhere('t.accountId = :accountId', { accountId });
    if (from) qb.andWhere('t.date >= :from', { from });
    if (to) qb.andWhere('t.date <= :to', { to });
    if (q) {
      // Escape LIKE wildcards so user input is matched literally.
      const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      qb.andWhere('t.description ILIKE :q', { q: `%${escaped}%` });
    }

    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map(toView), total, page, pageSize };
  }

  async get(userId: string, id: string): Promise<TransactionView> {
    return toView(await this.findOwned(userId, id));
  }

  async create(userId: string, dto: CreateTransactionDto): Promise<TransactionView> {
    const account = await this.accounts.findOwned(userId, dto.accountId);
    if (account.archivedAt) throw new BadRequestException('Account is archived');
    const tx = await this.transactions.save(
      this.transactions.create({
        userId,
        accountId: dto.accountId,
        date: dto.date,
        amount: dto.amount,
        description: dto.description,
        notes: dto.notes ?? null,
      }),
    );
    return toView(tx);
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto): Promise<TransactionView> {
    const tx = await this.findOwned(userId, id);
    if (dto.accountId && dto.accountId !== tx.accountId) {
      const target = await this.accounts.findOwned(userId, dto.accountId);
      if (target.archivedAt) throw new BadRequestException('Account is archived');
    }
    Object.assign(tx, dto);
    return toView(await this.transactions.save(tx));
  }

  async remove(userId: string, id: string): Promise<void> {
    const tx = await this.findOwned(userId, id);
    await this.transactions.remove(tx);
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
  date: t.date,
  amount: t.amount,
  description: t.description,
  notes: t.notes,
});
