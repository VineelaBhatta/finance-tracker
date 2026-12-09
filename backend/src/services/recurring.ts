import { addDays, addMonths, daysInclusive } from './dashboard-periods.js';

export interface SpendRow {
  description: string;
  date: string; // YYYY-MM-DD
  amount: number; // positive minor units spent
}

export type Frequency = 'weekly' | 'monthly';

export interface RecurringItem {
  name: string;
  frequency: Frequency;
  occurrences: number;
  /** Typical payment in minor units. */
  averageAmount: number;
  lastDate: string;
  nextExpected: string;
  /** What this costs per month, in minor units. */
  monthlyCost: number;
}

/** Groups "UPI-NETFLIX-4821" and "NETFLIX.COM 9930" under one name: lower-case, no digits or punctuation. */
export function normaliseName(description: string): string {
  return description
    .toLowerCase()
    .replace(/[0-9]+/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const SHAPES: Record<Frequency, { min: number; max: number; allowedGap: [number, number]; perMonth: number }> = {
  monthly: { min: 26, max: 35, allowedGap: [24, 38], perMonth: 1 },
  weekly: { min: 6, max: 8, allowedGap: [5, 9], perMonth: 52 / 12 },
};

/** The payments must be about this stable (largest minus smallest, as a share of the average) to count as a subscription. */
const MAX_AMOUNT_SPREAD = 0.25;
const MIN_OCCURRENCES = 3;
/** A pattern that stopped long ago isn't "recurring" any more. */
const LAPSED_AFTER_PERIODS = 1.6;

/**
 * Finds payments that repeat on a steady schedule for a steady amount (subscriptions, rent, broadband).
 * A pure function: pass the spending history and today's date.
 */
export function detectRecurring(rows: SpendRow[], today: string): RecurringItem[] {
  const groups = new Map<string, SpendRow[]>();
  for (const row of rows) {
    const key = normaliseName(row.description);
    if (key) groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const found: RecurringItem[] = [];
  for (const [, group] of groups) {
    const payments = [...group].sort((a, b) => a.date.localeCompare(b.date));
    if (payments.length < MIN_OCCURRENCES) continue;

    const amounts = payments.map((p) => p.amount);
    const average = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    if ((Math.max(...amounts) - Math.min(...amounts)) / average > MAX_AMOUNT_SPREAD) continue;

    const gaps = payments.slice(1).map((p, i) => daysInclusive(payments[i].date, p.date) - 1);
    const typical = median(gaps);
    const frequency = (Object.keys(SHAPES) as Frequency[]).find((f) => typical >= SHAPES[f].min && typical <= SHAPES[f].max);
    if (!frequency) continue;

    const { allowedGap, perMonth } = SHAPES[frequency];
    const regular = gaps.filter((g) => g >= allowedGap[0] && g <= allowedGap[1]).length;
    if (regular / gaps.length < 0.7) continue;

    const last = payments[payments.length - 1];
    // Monthly bills fall on the same day each month (15 Nov -> 15 Dec), not "30.5 days later".
    const nextExpected = frequency === 'monthly' ? addMonths(last.date, 1) : addDays(last.date, Math.round(typical));
    // Still active: the next payment isn't long overdue.
    if (daysInclusive(last.date, today) - 1 > typical * LAPSED_AFTER_PERIODS) continue;

    found.push({
      // Show the most recent wording of the description, not the normalised key.
      name: last.description,
      frequency,
      occurrences: payments.length,
      averageAmount: Math.round(average),
      lastDate: last.date,
      nextExpected,
      monthlyCost: Math.round(average * perMonth),
    });
  }
  return found.sort((a, b) => b.monthlyCost - a.monthlyCost || a.name.localeCompare(b.name));
}
