import { api } from './client'

export interface Totals {
  income: number
  expense: number
  net: number
  transactionCount: number
}
export interface Summary extends Totals {
  currency: string
  from: string
  to: string
  previous: Totals & { from: string; to: string }
}
export interface CategorySpend {
  categoryId: string | null
  name: string
  color: string
  total: number
  count: number
}
export interface SpendingByCategory {
  currency: string
  totalExpense: number
  items: CategorySpend[]
}
export interface TrendMonth {
  month: string // 'YYYY-MM'
  income: number
  expense: number
  net: number
}
export interface NetWorthMonth {
  month: string
  netWorth: number
}
export interface TopSpendingItem {
  name: string
  total: number
  count: number
}

const query = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v))
  return p.toString()
}

export interface PeriodParams {
  from: string
  to: string
  currency?: string
}

export const getCurrencies = () => api<string[]>('/dashboard/currencies')
export const getSummary = (p: PeriodParams) => api<Summary>(`/dashboard/summary?${query({ ...p })}`)
export const getSpendingByCategory = (p: PeriodParams) =>
  api<SpendingByCategory>(`/dashboard/spending-by-category?${query({ ...p })}`)
export const getTopSpending = (p: PeriodParams, limit = 5) =>
  api<{ currency: string; items: TopSpendingItem[] }>(`/dashboard/top-spending?${query({ ...p, limit })}`)
export const getMonthlyTrend = (currency?: string, months = 12) =>
  api<{ currency: string; months: TrendMonth[] }>(`/dashboard/monthly-trend?${query({ currency, months })}`)
export const getNetWorth = (currency?: string, months = 12) =>
  api<{ currency: string; months: NetWorthMonth[] }>(`/dashboard/net-worth?${query({ currency, months })}`)

export interface RecurringItem {
  name: string
  frequency: 'weekly' | 'monthly'
  occurrences: number
  averageAmount: number
  lastDate: string
  nextExpected: string
  monthlyCost: number
}
export const getRecurring = (currency?: string) =>
  api<{ currency: string; monthlyTotal: number; items: RecurringItem[] }>(`/dashboard/recurring?${query({ currency })}`)
