import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import type { CreateBudgetDto, UpdateBudgetDto } from '../dto/budget.dto.js';
import { Budget } from '../entities/budget.entity.js';
import { type BudgetStatus, budgetProgress } from './budget-math.js';
import { CategoriesService } from './categories.service.js';
import { monthEnd, monthStart, todayLocal } from './dashboard-periods.js';

export interface BudgetView {
  id: string;
  /** null = the overall budget for all spending. */
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  currency: string;
  amount: number;
  alertThreshold: number;
  month: string;
  spent: number;
  remaining: number;
  percent: number;
  status: BudgetStatus;
  projected: number | null;
  onPaceToExceed: boolean;
}

@Injectable()
export class BudgetsService {
  constructor(
    @InjectRepository(Budget) private readonly budgets: Repository<Budget>,
    private readonly categories: CategoriesService,
    private readonly db: DataSource,
  ) {}

  /** Every budget with its progress for one month (default: the current month). */
  async list(userId: string, month?: string): Promise<BudgetView[]> {
    const today = todayLocal();
    const key = month ?? today.slice(0, 7);
    const isCurrent = key === today.slice(0, 7);
    const pace = isCurrent
      ? { daysElapsed: Number(today.slice(8, 10)), daysInMonth: Number(monthEnd(key).slice(8, 10)) }
      : undefined;

    const [rows, spent] = await Promise.all([
      this.budgets.find({ where: { userId }, relations: { category: true } }),
      this.spentByCategory(userId, key),
    ]);

    return rows
      .map((b): BudgetView => {
        const used = b.categoryId ? (spent.byCategory.get(`${b.categoryId}|${b.currency}`) ?? 0) : (spent.total.get(b.currency) ?? 0);
        return {
          id: b.id,
          categoryId: b.categoryId,
          categoryName: b.category?.name ?? null,
          categoryColor: b.category?.color ?? null,
          currency: b.currency,
          amount: b.amount,
          alertThreshold: b.alertThreshold,
          month: key,
          spent: used,
          ...budgetProgress({ limit: b.amount, spent: used, threshold: b.alertThreshold, pace }),
        };
      })
      .sort(
        (a, b) =>
          Number(b.categoryId === null) - Number(a.categoryId === null) || // overall budget first
          a.currency.localeCompare(b.currency) ||
          (a.categoryName ?? '').localeCompare(b.categoryName ?? ''),
      );
  }

  /** Budgets that have reached their alert threshold this month. Computed on demand, never stored. */
  async alerts(userId: string): Promise<BudgetView[]> {
    return (await this.list(userId)).filter((b) => b.status !== 'ok');
  }

  async create(userId: string, dto: CreateBudgetDto): Promise<BudgetView> {
    const categoryId = dto.categoryId ?? null;
    if (categoryId) await this.categories.findOwned(userId, categoryId);

    const clash = await this.budgets.findOneBy({ userId, categoryId: categoryId ?? IsNull(), currency: dto.currency });
    if (clash) {
      throw new ConflictException(
        categoryId ? 'This category already has a budget in this currency' : 'You already have an overall budget in this currency',
      );
    }
    const saved = await this.budgets.save(
      this.budgets.create({ userId, categoryId, currency: dto.currency, amount: dto.amount, alertThreshold: dto.alertThreshold }),
    );
    return this.view(userId, saved.id);
  }

  async update(userId: string, id: string, dto: UpdateBudgetDto): Promise<BudgetView> {
    const budget = await this.findOwned(userId, id);
    if (dto.amount !== undefined) budget.amount = dto.amount;
    if (dto.alertThreshold !== undefined) budget.alertThreshold = dto.alertThreshold;
    await this.budgets.save(budget);
    return this.view(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.budgets.remove(await this.findOwned(userId, id));
  }

  /** Throws 404 (not 403) for other users' budgets so existence isn't revealed. */
  private async findOwned(userId: string, id: string) {
    const budget = await this.budgets.findOneBy({ id, userId });
    if (!budget) throw new NotFoundException('Budget not found');
    return budget;
  }

  private async view(userId: string, id: string): Promise<BudgetView> {
    const found = (await this.list(userId)).find((b) => b.id === id);
    if (!found) throw new NotFoundException('Budget not found');
    return found;
  }

  /** Expense totals for the month: per category+currency, and across all spending per currency. */
  private async spentByCategory(userId: string, key: string) {
    const rows: { categoryId: string | null; currency: string; spent: string }[] = await this.db.query(
      `SELECT t.category_id AS "categoryId", a.currency AS currency, SUM(-t.amount) AS spent
         FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.user_id = $1 AND t.amount < 0 AND t.date BETWEEN $2 AND $3
        GROUP BY t.category_id, a.currency`,
      [userId, monthStart(key), monthEnd(key)],
    );
    const byCategory = new Map<string, number>();
    const total = new Map<string, number>();
    for (const r of rows) {
      const spent = Number(r.spent);
      total.set(r.currency, (total.get(r.currency) ?? 0) + spent);
      if (r.categoryId) byCategory.set(`${r.categoryId}|${r.currency}`, spent);
    }
    return { byCategory, total };
  }
}
