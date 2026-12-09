import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DEFAULT_CATEGORIES } from '../config/default-categories.js';
import { Account, type AccountType } from '../entities/account.entity.js';
import { Budget } from '../entities/budget.entity.js';
import { Category } from '../entities/category.entity.js';
import { Rule, type RuleMatchType } from '../entities/rule.entity.js';
import { CategorySource, Transaction } from '../entities/transaction.entity.js';
import { todayLocal } from './dashboard-periods.js';
import { DEMO_ACCOUNTS, DEMO_BUDGETS, DEMO_RULES, generateDemoTransactions } from './demo-data.js';
import { findMatchingRule } from './rule-engine.js';

const BATCH = 500;

@Injectable()
export class DemoService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
  ) {}

  /**
   * Fills an EMPTY user (no accounts yet) with sample accounts, transactions, rules and budgets, all or nothing.
   * Refusing non-empty users means this can never mix sample data into someone's real records.
   */
  async load(userId: string) {
    if (await this.accounts.existsBy({ userId })) {
      throw new ConflictException('Sample data can only be loaded into an empty account (one with no accounts yet)');
    }

    return this.db.transaction(async (m) => {
      // Every category the sample rules and budgets need must exist, even if the user deleted a default one.
      const existing = await m.find(Category, { where: { userId } });
      const byName = new Map(existing.map((c) => [c.name, c.id]));
      const needed = new Set([...DEMO_RULES.map((r) => r.category), ...DEMO_BUDGETS.flatMap((b) => (b.category ? [b.category] : []))]);
      for (const name of needed) {
        if (byName.has(name)) continue;
        const def = DEFAULT_CATEGORIES.find((c) => c.name === name)!;
        const created = await m.save(Category, m.create(Category, { userId, ...def }));
        byName.set(name, created.id);
      }

      const accountIds = new Map<string, string>();
      for (const a of DEMO_ACCOUNTS) {
        const saved = await m.save(
          Account,
          m.create(Account, { userId, name: a.name, type: a.type as AccountType, currency: 'INR', openingBalance: a.openingBalance, archivedAt: null }),
        );
        accountIds.set(a.key, saved.id);
      }

      const rules = await m.save(
        Rule,
        DEMO_RULES.map((r) =>
          m.create(Rule, { userId, categoryId: byName.get(r.category)!, matchType: r.matchType as RuleMatchType, pattern: r.pattern, priority: r.priority }),
        ),
      );

      // The same rule engine the app uses decides each category, so the sample data shows rules at work.
      const rows = generateDemoTransactions(todayLocal()).map((t) => {
        const rule = findMatchingRule(t.description, rules);
        return {
          userId,
          accountId: accountIds.get(t.account)!,
          date: t.date,
          amount: t.amount,
          description: t.description,
          notes: null,
          categoryId: rule?.categoryId ?? null,
          categorySource: rule ? CategorySource.RULE : null,
          importId: null,
          dedupeHash: null,
        };
      });
      for (let i = 0; i < rows.length; i += BATCH) {
        await m.insert(Transaction, rows.slice(i, i + BATCH));
      }

      await m.save(
        Budget,
        DEMO_BUDGETS.map((b) =>
          m.create(Budget, { userId, categoryId: b.category ? byName.get(b.category)! : null, currency: 'INR', amount: b.amount, alertThreshold: b.alertThreshold }),
        ),
      );

      return { accounts: DEMO_ACCOUNTS.length, transactions: rows.length, rules: rules.length, budgets: DEMO_BUDGETS.length };
    });
  }
}
