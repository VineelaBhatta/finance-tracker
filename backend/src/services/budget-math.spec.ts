import { budgetProgress } from './budget-math.js';

const base = { limit: 100_000, threshold: 80 };

describe('budgetProgress status', () => {
  it('is ok below the threshold', () => {
    expect(budgetProgress({ ...base, spent: 79_999 }).status).toBe('ok');
    expect(budgetProgress({ ...base, spent: 0 })).toMatchObject({ status: 'ok', percent: 0, remaining: 100_000 });
  });

  it('warns exactly at the threshold, with no rounding error at the boundary', () => {
    expect(budgetProgress({ ...base, spent: 80_000 }).status).toBe('warning');
    // 0.1 + 0.2 style traps can't happen: comparison is integer cross-multiplication.
    expect(budgetProgress({ limit: 3, threshold: 33, spent: 1 }).status).toBe('warning'); // 33.3% >= 33%
    expect(budgetProgress({ limit: 3, threshold: 34, spent: 1 }).status).toBe('ok'); // 33.3% < 34%
  });

  it('is warning (not over) when spending exactly the limit, and over only beyond it', () => {
    expect(budgetProgress({ ...base, spent: 100_000 })).toMatchObject({ status: 'warning', percent: 100, remaining: 0 });
    expect(budgetProgress({ ...base, spent: 100_001 }).status).toBe('over');
  });

  it('reports overspend as a negative remainder and a percent above 100', () => {
    expect(budgetProgress({ ...base, spent: 150_000 })).toMatchObject({ status: 'over', percent: 150, remaining: -50_000 });
  });

  it('a 100% threshold only warns at the limit itself', () => {
    expect(budgetProgress({ limit: 1000, threshold: 100, spent: 999 }).status).toBe('ok');
    expect(budgetProgress({ limit: 1000, threshold: 100, spent: 1000 }).status).toBe('warning');
  });
});

describe('budgetProgress pace projection', () => {
  it('is null for past months (no pace given)', () => {
    expect(budgetProgress({ ...base, spent: 50_000 }).projected).toBeNull();
  });

  it('waits for a few days of data before projecting', () => {
    expect(budgetProgress({ ...base, spent: 90_000, pace: { daysElapsed: 2, daysInMonth: 30 } }).projected).toBeNull();
  });

  it('extrapolates the current pace to the end of the month', () => {
    const p = budgetProgress({ ...base, spent: 30_000, pace: { daysElapsed: 10, daysInMonth: 30 } });
    expect(p.projected).toBe(90_000);
    expect(p.onPaceToExceed).toBe(false);
  });

  it('flags a budget that is on pace to be exceeded but is not yet', () => {
    const p = budgetProgress({ ...base, spent: 60_000, pace: { daysElapsed: 10, daysInMonth: 30 } });
    expect(p).toMatchObject({ status: 'ok', projected: 180_000, onPaceToExceed: true });
  });

  it('does not flag "on pace" once it is already over', () => {
    const p = budgetProgress({ ...base, spent: 120_000, pace: { daysElapsed: 10, daysInMonth: 30 } });
    expect(p).toMatchObject({ status: 'over', onPaceToExceed: false });
  });
});
