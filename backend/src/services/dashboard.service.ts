import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { PeriodQuery, TopSpendingQuery, TrendQuery } from '../dto/dashboard.dto.js';
import { addDays, daysInclusive, monthEnd, monthKeys, monthStart, previousPeriod, todayLocal } from './dashboard-periods.js';
import { detectRecurring } from './recurring.js';

export interface Totals {
  income: number;
  expense: number;
  net: number;
  transactionCount: number;
}

const MAX_PERIOD_DAYS = 3660;
const num = (v: string | number | null | undefined) => Number(v ?? 0);

/**
 * Read-only analytics. Every query is scoped to the signed-in user and to ONE currency, because
 * amounts in different currencies must never be added together. Amounts are integer minor units.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly db: DataSource) {}

  async currencies(userId: string): Promise<string[]> {
    const rows: { currency: string }[] = await this.db.query(
      'SELECT currency FROM accounts WHERE user_id = $1 GROUP BY currency ORDER BY MIN(created_at)',
      [userId],
    );
    return rows.map((r) => r.currency);
  }

  async summary(userId: string, q: PeriodQuery) {
    this.assertPeriod(q.from, q.to);
    const currency = await this.resolveCurrency(userId, q.currency);
    const prev = previousPeriod(q.from, q.to);
    const [current, previous] = await Promise.all([
      this.totals(userId, currency, q.from, q.to),
      this.totals(userId, currency, prev.from, prev.to),
    ]);
    return { currency, from: q.from, to: q.to, ...current, previous: { ...prev, ...previous } };
  }

  async spendingByCategory(userId: string, q: PeriodQuery) {
    this.assertPeriod(q.from, q.to);
    const currency = await this.resolveCurrency(userId, q.currency);
    const rows: { categoryId: string | null; name: string; color: string; total: string; count: string }[] =
      await this.db.query(
        `SELECT c.id AS "categoryId",
                COALESCE(c.name, 'Uncategorised') AS name,
                COALESCE(c.color, '#94a3b8') AS color,
                SUM(-t.amount) AS total,
                COUNT(*) AS count
           FROM transactions t
           JOIN accounts a ON a.id = t.account_id
           LEFT JOIN categories c ON c.id = t.category_id
          WHERE t.user_id = $1 AND a.currency = $2 AND t.amount < 0 AND t.date BETWEEN $3 AND $4
          GROUP BY c.id, c.name, c.color
          ORDER BY total DESC, name ASC`,
        [userId, currency, q.from, q.to],
      );
    const items = rows.map((r) => ({ ...r, total: num(r.total), count: num(r.count) }));
    return { currency, from: q.from, to: q.to, totalExpense: items.reduce((s, r) => s + r.total, 0), items };
  }

  /** Income and expense per calendar month. Months with no activity are included as zeros so charts have no gaps. */
  async monthlyTrend(userId: string, q: TrendQuery) {
    const currency = await this.resolveCurrency(userId, q.currency);
    const keys = monthKeys(q.until ?? todayLocal(), q.months);
    const byMonth = await this.monthlyTotals(userId, currency, monthStart(keys[0]), monthEnd(keys[keys.length - 1]));
    return {
      currency,
      months: keys.map((month) => {
        const { income = 0, expense = 0 } = byMonth.get(month) ?? {};
        return { month, income, expense, net: income - expense };
      }),
    };
  }

  /** Total balance of all accounts at the end of each month: opening balances plus every transaction up to then. */
  async netWorth(userId: string, q: TrendQuery) {
    const currency = await this.resolveCurrency(userId, q.currency);
    const keys = monthKeys(q.until ?? todayLocal(), q.months);
    const start = monthStart(keys[0]);

    const [[opening], [before]] = await Promise.all([
      this.db.query('SELECT COALESCE(SUM(opening_balance), 0) AS v FROM accounts WHERE user_id = $1 AND currency = $2', [
        userId,
        currency,
      ]),
      this.db.query(
        `SELECT COALESCE(SUM(t.amount), 0) AS v FROM transactions t JOIN accounts a ON a.id = t.account_id
          WHERE t.user_id = $1 AND a.currency = $2 AND t.date < $3`,
        [userId, currency, start],
      ),
    ]);
    const byMonth = await this.monthlyTotals(userId, currency, start, monthEnd(keys[keys.length - 1]));

    let running = num(opening.v) + num(before.v);
    return {
      currency,
      months: keys.map((month) => {
        const { income = 0, expense = 0 } = byMonth.get(month) ?? {};
        running += income - expense;
        return { month, netWorth: running };
      }),
    };
  }

  /** Biggest expenses grouped by (case-insensitive) description. */
  async topSpending(userId: string, q: TopSpendingQuery) {
    this.assertPeriod(q.from, q.to);
    const currency = await this.resolveCurrency(userId, q.currency);
    const rows: { name: string; total: string; count: string }[] = await this.db.query(
      `SELECT MAX(t.description) AS name, SUM(-t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.user_id = $1 AND a.currency = $2 AND t.amount < 0 AND t.date BETWEEN $3 AND $4
        GROUP BY LOWER(TRIM(t.description))
        ORDER BY total DESC, name ASC
        LIMIT $5`,
      [userId, currency, q.from, q.to, q.limit],
    );
    return {
      currency,
      items: rows.map((r) => ({ name: r.name, total: num(r.total), count: num(r.count) })),
    };
  }

  /** Subscriptions, rent and other payments that repeat on a steady schedule for a steady amount. */
  async recurring(userId: string, currencyParam?: string) {
    const currency = await this.resolveCurrency(userId, currencyParam);
    const today = todayLocal();
    const rows: { description: string; date: string; amount: string }[] = await this.db.query(
      `SELECT t.description AS description, to_char(t.date, 'YYYY-MM-DD') AS date, (-t.amount) AS amount
         FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.user_id = $1 AND a.currency = $2 AND t.amount < 0 AND t.date BETWEEN $3 AND $4`,
      [userId, currency, addDays(today, -400), today],
    );
    const items = detectRecurring(
      rows.map((r) => ({ description: r.description, date: r.date, amount: Number(r.amount) })),
      today,
    );
    return { currency, monthlyTotal: items.reduce((sum, i) => sum + i.monthlyCost, 0), items };
  }

  private async totals(userId: string, currency: string, from: string, to: string): Promise<Totals> {
    const [row] = await this.db.query(
      `SELECT COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount END), 0) AS income,
              COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount END), 0) AS expense,
              COUNT(*) AS count
         FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.user_id = $1 AND a.currency = $2 AND t.date BETWEEN $3 AND $4`,
      [userId, currency, from, to],
    );
    const income = num(row.income);
    const expense = num(row.expense);
    return { income, expense, net: income - expense, transactionCount: num(row.count) };
  }

  private async monthlyTotals(userId: string, currency: string, from: string, to: string) {
    const rows: { month: string; income: string; expense: string }[] = await this.db.query(
      `SELECT to_char(t.date, 'YYYY-MM') AS month,
              COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount END), 0) AS income,
              COALESCE(SUM(CASE WHEN t.amount < 0 THEN -t.amount END), 0) AS expense
         FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.user_id = $1 AND a.currency = $2 AND t.date BETWEEN $3 AND $4
        GROUP BY 1`,
      [userId, currency, from, to],
    );
    return new Map(rows.map((r) => [r.month, { income: num(r.income), expense: num(r.expense) }]));
  }

  private async resolveCurrency(userId: string, requested?: string): Promise<string> {
    if (requested) return requested;
    return (await this.currencies(userId))[0] ?? 'INR';
  }

  private assertPeriod(from: string, to: string) {
    if (from > to) throw new BadRequestException('"from" must not be after "to"');
    if (daysInclusive(from, to) > MAX_PERIOD_DAYS) throw new BadRequestException('The period is too long (max 10 years)');
  }
}
