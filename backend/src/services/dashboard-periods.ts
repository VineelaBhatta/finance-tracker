/** Pure date helpers for the dashboard. All dates are 'YYYY-MM-DD' strings, handled in UTC so no time zone can shift a day. */

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const DAY_MS = 86_400_000;

export function addDays(date: string, days: number): string {
  return fmt(new Date(toDate(date).getTime() + days * DAY_MS));
}

/** Same day in a later (or earlier) month, clamped to that month's last day: 31 Jan + 1 month = 28 Feb. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay))));
}

/** Number of days in [from, to], both inclusive. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS) + 1;
}

/** The period of equal length immediately before [from, to], used for "vs last period" comparisons. */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const days = daysInclusive(from, to);
  const prevTo = addDays(from, -1);
  return { from: addDays(prevTo, -(days - 1)), to: prevTo };
}

/** 'YYYY-MM' keys for the `months` calendar months ending with the month of `until`, oldest first. */
export function monthKeys(until: string, months: number): string[] {
  const [y, m] = until.split('-').map(Number);
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const index = y * 12 + (m - 1) - i;
    keys.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`);
  }
  return keys;
}

export const monthStart = (key: string) => `${key}-01`;

export function monthEnd(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return fmt(new Date(Date.UTC(y, m, 0))); // day 0 of the next month = last day of this one
}

export function todayLocal(now = new Date()): string {
  return now.toLocaleDateString('en-CA'); // YYYY-MM-DD in the server's local time zone
}
