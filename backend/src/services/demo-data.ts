import { addDays, monthEnd, monthKeys, monthStart } from './dashboard-periods.js';

/**
 * Realistic sample data for the demo mode: about three months of an Indian salaried person's money.
 * Pure and deterministic (seeded random numbers), so it is easy to test and always looks the same.
 * Amounts are integer paise. Category names refer to the default categories every user gets.
 */

export interface DemoAccount {
  key: 'bank' | 'cash';
  name: string;
  type: 'bank' | 'cash';
  openingBalance: number;
}
export interface DemoTransaction {
  account: DemoAccount['key'];
  date: string;
  amount: number;
  description: string;
}
export interface DemoRule {
  matchType: 'contains' | 'starts_with';
  pattern: string;
  category: string;
  priority: number;
}
export interface DemoBudget {
  category: string | null; // null = overall
  amount: number;
  alertThreshold: number;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { key: 'bank', name: 'HDFC Savings', type: 'bank', openingBalance: 15_000_000 }, // ₹1,50,000
  { key: 'cash', name: 'Cash Wallet', type: 'cash', openingBalance: 2_000_000 }, // ₹20,000
];

export const DEMO_RULES: DemoRule[] = [
  { matchType: 'starts_with', pattern: 'neft salary', category: 'Salary', priority: 10 },
  { matchType: 'starts_with', pattern: 'interest credit', category: 'Interest', priority: 10 },
  { matchType: 'contains', pattern: 'rent', category: 'Rent & Housing', priority: 20 },
  { matchType: 'contains', pattern: 'swiggy', category: 'Food & Dining', priority: 30 },
  { matchType: 'contains', pattern: 'zomato', category: 'Food & Dining', priority: 30 },
  { matchType: 'contains', pattern: 'bigbasket', category: 'Groceries', priority: 30 },
  { matchType: 'contains', pattern: 'dmart', category: 'Groceries', priority: 30 },
  { matchType: 'contains', pattern: 'uber', category: 'Transport', priority: 30 },
  { matchType: 'contains', pattern: 'ola ride', category: 'Transport', priority: 30 },
  { matchType: 'contains', pattern: 'netflix', category: 'Entertainment', priority: 30 },
  { matchType: 'contains', pattern: 'spotify', category: 'Entertainment', priority: 30 },
  { matchType: 'contains', pattern: 'amazon', category: 'Shopping', priority: 40 },
  { matchType: 'contains', pattern: 'bescom', category: 'Bills & Utilities', priority: 30 },
  { matchType: 'contains', pattern: 'act fibernet', category: 'Bills & Utilities', priority: 30 },
  { matchType: 'contains', pattern: 'airtel', category: 'Bills & Utilities', priority: 30 },
  { matchType: 'contains', pattern: 'apollo', category: 'Health', priority: 30 },
];

export const DEMO_BUDGETS: DemoBudget[] = [
  { category: null, amount: 6_000_000, alertThreshold: 80 }, // ₹60,000 overall
  { category: 'Food & Dining', amount: 450_000, alertThreshold: 80 }, // ₹4,500
  { category: 'Groceries', amount: 1_000_000, alertThreshold: 85 }, // ₹10,000
  { category: 'Transport', amount: 250_000, alertThreshold: 80 }, // ₹2,500
  { category: 'Shopping', amount: 500_000, alertThreshold: 80 }, // ₹5,000
];

/** Small, fast, seedable random number generator (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the demo transactions for the three full months before `today`'s month plus the current month
 * up to and including `today`. Nothing is ever dated in the future.
 */
export function generateDemoTransactions(today: string): DemoTransaction[] {
  const random = rng(20261209);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const rupees = (min: number, max: number) => between(min, max) * 100; // whole rupees, in paise
  const out: DemoTransaction[] = [];

  for (const key of monthKeys(today, 4)) {
    const day = (d: number) => {
      const last = Number(monthEnd(key).slice(8, 10));
      return `${key}-${String(Math.min(d, last)).padStart(2, '0')}`;
    };
    const add = (account: DemoTransaction['account'], d: number, amount: number, description: string) => {
      const date = day(d);
      if (date <= today) out.push({ account, date, amount, description });
    };

    // Fixed monthly money
    add('bank', 1, 8_500_000, 'NEFT SALARY ACME TECHNOLOGIES');
    add('bank', 3, -2_200_000, 'NEFT RENT - PRIYA REALTY');
    add('bank', 7, -rupees(1100, 1900), 'BESCOM ELECTRICITY BILL');
    add('bank', 9, -104_900, 'ACT FIBERNET BROADBAND');
    add('bank', 12, -59_900, 'AIRTEL POSTPAID');
    add('bank', 15, -64_900, 'NETFLIX.COM');
    add('bank', 17, -11_900, 'SPOTIFY INDIA');
    add('bank', 28, rupees(300, 650), 'INTEREST CREDIT');

    // Weekly groceries
    for (const d of [2, 9, 16, 23]) {
      add('bank', d, -rupees(1400, 3200), random() < 0.7 ? 'BIGBASKET ORDER' : 'DMART RETAIL');
    }
    // Food delivery, a handful a month
    for (let i = 0; i < 7; i++) {
      add('bank', between(1, 28), -rupees(220, 720), random() < 0.6 ? `UPI-SWIGGY-${between(1000, 9999)}` : 'ZOMATO ORDER');
    }
    // Cabs and rides paid in cash
    for (let i = 0; i < 6; i++) {
      add('cash', between(1, 28), -rupees(90, 420), random() < 0.65 ? 'UBER TRIP' : 'OLA RIDE');
    }
    // Shopping (one purchase has no rule, so the dashboard shows an Uncategorised slice too)
    for (let i = 0; i < 2; i++) add('bank', between(4, 26), -rupees(600, 3400), 'POS AMAZON PAY INDIA');
    add('bank', between(5, 24), -rupees(900, 2600), 'MYNTRA DESIGNS');
    if (random() < 0.7) add('bank', between(2, 27), -rupees(250, 950), 'APOLLO PHARMACY');
    add('cash', between(10, 20), -rupees(150, 500), 'Chai and snacks');
  }

  // Newest first reads naturally, and ordering is stable for tests.
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description));
}

/** First day shown in the demo data, handy for tests and docs. */
export const demoStart = (today: string) => monthStart(monthKeys(today, 4)[0]);
export const dayBefore = (date: string) => addDays(date, -1);
