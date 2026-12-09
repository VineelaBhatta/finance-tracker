export type BudgetStatus = 'ok' | 'warning' | 'over';

export interface ProgressInput {
  /** Monthly limit in minor units. */
  limit: number;
  /** Spent so far this month in minor units (a positive number). */
  spent: number;
  /** Alert once this percentage of the limit is used (1-100). */
  threshold: number;
  /** Set only for the current month: days elapsed so far and the length of the month. */
  pace?: { daysElapsed: number; daysInMonth: number };
}

export interface BudgetProgress {
  remaining: number;
  /** Whole percent of the limit used (may exceed 100). */
  percent: number;
  status: BudgetStatus;
  /** Estimated month-end spending at the current pace, or null when it can't be estimated yet. */
  projected: number | null;
  /** True when the pace points at overspending even though the limit isn't exceeded yet. */
  onPaceToExceed: boolean;
}

/** A pace estimate from only a day or two of data is noise, so wait a few days. */
export const MIN_DAYS_FOR_PROJECTION = 3;

/**
 * Pure budget maths with integer arithmetic only. Comparisons are cross-multiplied
 * (spent * 100 >= threshold * limit) so no division can introduce rounding at the boundary.
 */
export function budgetProgress({ limit, spent, threshold, pace }: ProgressInput): BudgetProgress {
  const status: BudgetStatus = spent > limit ? 'over' : spent * 100 >= threshold * limit ? 'warning' : 'ok';

  let projected: number | null = null;
  if (pace && pace.daysElapsed >= MIN_DAYS_FOR_PROJECTION) {
    projected = Math.round((spent * pace.daysInMonth) / pace.daysElapsed);
  }

  return {
    remaining: limit - spent,
    percent: Math.round((spent * 100) / limit),
    status,
    projected,
    onPaceToExceed: status !== 'over' && projected !== null && projected > limit,
  };
}
