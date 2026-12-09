import { api } from './client'

export const getDemoStatus = () => api<{ enabled: boolean }>('/demo/status')

/** Fills a brand-new (empty) account with sample accounts, transactions, rules and budgets. */
export const loadDemoData = () =>
  api<{ accounts: number; transactions: number; rules: number; budgets: number }>('/demo/load', { method: 'POST' })
