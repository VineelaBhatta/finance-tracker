import { findMatchingRule } from './rule-engine.js';
import { RuleMatchType } from '../entities/rule.entity.js';
import { DEMO_ACCOUNTS, DEMO_BUDGETS, DEMO_RULES, generateDemoTransactions } from './demo-data.js';

const TODAY = '2026-12-09';
const data = generateDemoTransactions(TODAY);
const rules = DEMO_RULES.map((r) => ({ ...r, matchType: r.matchType as RuleMatchType, createdAt: new Date(0) }));

describe('generateDemoTransactions', () => {
  it('is deterministic', () => {
    expect(generateDemoTransactions(TODAY)).toEqual(data);
  });

  it('covers four months and never dates anything in the future', () => {
    const months = new Set(data.map((t) => t.date.slice(0, 7)));
    expect([...months].sort()).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']);
    expect(data.every((t) => t.date <= TODAY)).toBe(true);
    expect(data.every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date))).toBe(true);
  });

  it('pays a salary of exactly ₹85,000 on the 1st of every month that has started', () => {
    const salaries = data.filter((t) => t.description.startsWith('NEFT SALARY'));
    expect(salaries.map((s) => s.date).sort()).toEqual(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']);
    expect(salaries.every((s) => s.amount === 8_500_000)).toBe(true);
  });

  it('uses whole integer paise, non-zero, with income positive and spending negative', () => {
    for (const t of data) {
      expect(Number.isInteger(t.amount)).toBe(true);
      expect(t.amount).not.toBe(0);
    }
    expect(data.some((t) => t.amount > 0)).toBe(true);
    expect(data.filter((t) => t.amount < 0).length).toBeGreaterThan(40);
  });

  it('spends a believable amount in a full month', () => {
    const spent = data
      .filter((t) => t.date.startsWith('2026-11') && t.amount < 0)
      .reduce((sum, t) => sum - t.amount, 0);
    expect(spent).toBeGreaterThan(4_000_000); // more than ₹40,000
    expect(spent).toBeLessThan(6_500_000); // and under ₹65,000
  });

  it('keeps spending within the paid salary, so the demo shows healthy savings', () => {
    const income = data.filter((t) => t.date.startsWith('2026-11') && t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const spent = data.filter((t) => t.date.startsWith('2026-11') && t.amount < 0).reduce((s, t) => s - t.amount, 0);
    expect(income).toBeGreaterThan(spent);
  });

  it('starts early in a month without inventing dates in the future', () => {
    const early = generateDemoTransactions('2026-12-02');
    expect(early.every((t) => t.date <= '2026-12-02')).toBe(true);
    expect(early.some((t) => t.date.startsWith('2026-12'))).toBe(true);
  });

  it('handles a short February', () => {
    const feb = generateDemoTransactions('2027-02-28').filter((t) => t.date.startsWith('2027-02'));
    expect(feb.every((t) => t.date <= '2027-02-28')).toBe(true);
  });
});

describe('demo accounts', () => {
  it('keeps the cash wallet positive: its spending never exceeds its opening balance', () => {
    const wallet = DEMO_ACCOUNTS.find((a) => a.key === 'cash')!;
    const cashSpend = data.filter((t) => t.account === 'cash').reduce((sum, t) => sum + t.amount, 0);
    expect(wallet.openingBalance + cashSpend).toBeGreaterThan(0);
  });
});

describe('demo rules and budgets', () => {
  it('rules categorise most transactions, and leave some uncategorised for realism', () => {
    const matched = data.filter((t) => findMatchingRule(t.description, rules));
    expect(matched.length / data.length).toBeGreaterThan(0.85);
    expect(matched.length).toBeLessThan(data.length); // e.g. MYNTRA and "Chai and snacks"
  });

  it('sends the key merchants to the right categories', () => {
    const cat = (d: string) => DEMO_RULES.find((r) => findMatchingRule(d, [{ ...r, matchType: r.matchType as RuleMatchType, createdAt: new Date(0) }]))?.category;
    expect(cat('UPI-SWIGGY-4821')).toBe('Food & Dining');
    expect(cat('UBER TRIP')).toBe('Transport');
    expect(cat('NEFT SALARY ACME TECHNOLOGIES')).toBe('Salary');
    expect(cat('NETFLIX.COM')).toBe('Entertainment');
  });

  it('has an overall budget and unique category budgets', () => {
    expect(DEMO_BUDGETS.filter((b) => b.category === null)).toHaveLength(1);
    const names = DEMO_BUDGETS.map((b) => b.category);
    expect(new Set(names).size).toBe(names.length);
    expect(DEMO_BUDGETS.every((b) => b.amount > 0 && b.alertThreshold >= 1 && b.alertThreshold <= 100)).toBe(true);
  });
});
