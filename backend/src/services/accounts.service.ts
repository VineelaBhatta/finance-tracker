import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import type { CreateAccountDto, UpdateAccountDto } from '../dto/account.dto.js';
import { Account } from '../entities/account.entity.js';
import { Transaction } from '../entities/transaction.entity.js';

export interface AccountView {
  id: string;
  name: string;
  type: Account['type'];
  currency: string;
  openingBalance: number;
  /** openingBalance + sum of all transactions, in minor units. Computed, never stored. */
  balance: number;
  archivedAt: Date | null;
}

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
  ) {}

  async list(userId: string, includeArchived = false): Promise<AccountView[]> {
    const rows = await this.accounts.find({
      where: includeArchived ? { userId } : { userId, archivedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    const sums = await this.balanceSums(userId);
    return rows.map((a) => this.toView(a, sums.get(a.id) ?? 0));
  }

  async get(userId: string, id: string): Promise<AccountView> {
    const account = await this.findOwned(userId, id);
    const sums = await this.balanceSums(userId, id);
    return this.toView(account, sums.get(id) ?? 0);
  }

  async create(userId: string, dto: CreateAccountDto): Promise<AccountView> {
    const account = await this.accounts.save(
      this.accounts.create({
        userId,
        name: dto.name,
        type: dto.type,
        currency: dto.currency,
        openingBalance: dto.openingBalance,
        archivedAt: null,
      }),
    );
    return this.toView(account, 0);
  }

  async update(userId: string, id: string, dto: UpdateAccountDto): Promise<AccountView> {
    const account = await this.findOwned(userId, id);
    Object.assign(account, dto);
    await this.accounts.save(account);
    return this.get(userId, id);
  }

  async setArchived(userId: string, id: string, archived: boolean): Promise<AccountView> {
    const account = await this.findOwned(userId, id);
    account.archivedAt = archived ? new Date() : null;
    await this.accounts.save(account);
    return this.get(userId, id);
  }

  /** Throws 404 (not 403) for other users' accounts so existence isn't revealed. */
  async findOwned(userId: string, id: string): Promise<Account> {
    const account = await this.accounts.findOneBy({ id, userId });
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  private async balanceSums(userId: string, accountId?: string) {
    const qb = this.transactions
      .createQueryBuilder('t')
      .select('t.accountId', 'accountId')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.userId = :userId', { userId })
      .groupBy('t.accountId');
    if (accountId) qb.andWhere('t.accountId = :accountId', { accountId });
    const rows = await qb.getRawMany<{ accountId: string; sum: string }>();
    return new Map(rows.map((r) => [r.accountId, Number(r.sum)]));
  }

  private toView(a: Account, txSum: number): AccountView {
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      openingBalance: a.openingBalance,
      balance: a.openingBalance + txSum,
      archivedAt: a.archivedAt,
    };
  }
}
