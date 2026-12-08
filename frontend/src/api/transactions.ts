import { api } from './client'

export interface Transaction {
  id: string
  accountId: string
  date: string
  amount: number
  description: string
  notes: string | null
}

export interface TransactionInput {
  accountId: string
  date: string
  amount: number
  description: string
  notes?: string
}

export interface TransactionFilters {
  accountId?: string
  from?: string
  to?: string
  q?: string
  page: number
  pageSize: number
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export const listTransactions = (filters: TransactionFilters) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return api<Page<Transaction>>(`/transactions?${params}`)
}
export const createTransaction = (input: TransactionInput) =>
  api<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(input) })
export const updateTransaction = (id: string, input: Partial<TransactionInput>) =>
  api<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteTransaction = (id: string) =>
  api<void>(`/transactions/${id}`, { method: 'DELETE' })
