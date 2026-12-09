import { addDays, addMonths, daysInclusive, monthEnd, monthKeys, monthStart, previousPeriod } from './dashboard-periods.js';

describe('dashboard period helpers', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29'); // leap year
  });

  it('counts days inclusively', () => {
    expect(daysInclusive('2026-12-01', '2026-12-31')).toBe(31);
    expect(daysInclusive('2026-12-05', '2026-12-05')).toBe(1);
  });

  it('previous period has the same length and ends the day before', () => {
    expect(previousPeriod('2026-12-01', '2026-12-31')).toEqual({ from: '2026-10-31', to: '2026-11-30' });
    expect(previousPeriod('2026-12-10', '2026-12-10')).toEqual({ from: '2026-12-09', to: '2026-12-09' });
    const p = previousPeriod('2026-03-01', '2026-03-07');
    expect(daysInclusive(p.from, p.to)).toBe(7);
    expect(p.to).toBe('2026-02-28');
  });

  it('builds month buckets ending at the given month, oldest first, across a year boundary', () => {
    expect(monthKeys('2026-02-15', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(monthKeys('2026-12-01', 1)).toEqual(['2026-12']);
    expect(monthKeys('2026-12-31', 12)).toHaveLength(12);
    expect(monthKeys('2026-12-31', 12)[0]).toBe('2026-01');
  });

  it('finds month start and end, including February in leap years', () => {
    expect(monthStart('2026-02')).toBe('2026-02-01');
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(monthEnd('2026-12')).toBe('2026-12-31');
    expect(monthEnd('2026-04')).toBe('2026-04-30');
  });

  it('adds months while keeping the day, clamped to short months and rolling over years', () => {
    expect(addMonths('2026-11-15', 1)).toBe('2026-12-15');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29'); // leap year
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
    expect(addMonths('2026-03-15', -3)).toBe('2025-12-15');
  });
});
