import { api } from './client'

export type BudgetStatus = 'ok' | 'warning' | 'over'

export interface Budget {
  id: string
  /** null = the overall budget covering all spending. */
  categoryId: string | null
  categoryName: string | null
  categoryColor: string | null
  currency: string
  amount: number
  alertThreshold: number
  month: string // 'YYYY-MM'
  spent: number
  remaining: number
  percent: number
  status: BudgetStatus
  projected: number | null
  onPaceToExceed: boolean
}

export interface BudgetInput {
  categoryId?: string | null
  currency?: string
  amount: number
  alertThreshold: number
}

export const listBudgets = (month?: string) => api<Budget[]>(`/budgets${month ? `?month=${month}` : ''}`)
export const listBudgetAlerts = () => api<Budget[]>('/budgets/alerts')
export const createBudget = (input: BudgetInput) =>
  api<Budget>('/budgets', { method: 'POST', body: JSON.stringify(input) })
export const updateBudget = (id: string, input: Pick<BudgetInput, 'amount' | 'alertThreshold'>) =>
  api<Budget>(`/budgets/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteBudget = (id: string) => api<void>(`/budgets/${id}`, { method: 'DELETE' })
