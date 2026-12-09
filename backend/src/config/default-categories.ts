import { CategoryType } from '../entities/category.entity.js';

/** Starter categories created for every new user. */
export const DEFAULT_CATEGORIES: { name: string; type: CategoryType; color: string }[] = [
  { name: 'Food & Dining', type: CategoryType.EXPENSE, color: '#f97316' },
  { name: 'Groceries', type: CategoryType.EXPENSE, color: '#84cc16' },
  { name: 'Rent & Housing', type: CategoryType.EXPENSE, color: '#6366f1' },
  { name: 'Transport', type: CategoryType.EXPENSE, color: '#0ea5e9' },
  { name: 'Shopping', type: CategoryType.EXPENSE, color: '#ec4899' },
  { name: 'Bills & Utilities', type: CategoryType.EXPENSE, color: '#eab308' },
  { name: 'Health', type: CategoryType.EXPENSE, color: '#ef4444' },
  { name: 'Entertainment', type: CategoryType.EXPENSE, color: '#a855f7' },
  { name: 'Travel', type: CategoryType.EXPENSE, color: '#14b8a6' },
  { name: 'Other', type: CategoryType.EXPENSE, color: '#64748b' },
  { name: 'Salary', type: CategoryType.INCOME, color: '#10b981' },
  { name: 'Interest', type: CategoryType.INCOME, color: '#22c55e' },
  { name: 'Other income', type: CategoryType.INCOME, color: '#06b6d4' },
];
