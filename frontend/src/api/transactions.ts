import { api, apiDownload } from './client'

export interface Transaction {
  id: string
  accountId: string
  categoryId: string | null
  /** 'manual' = picked by the user (rules never overwrite it); 'rule' = set by a rule. */
  categorySource: 'manual' | 'rule' | null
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
  /** Omit to let rules choose; null on edit hands control back to the rules. */
  categoryId?: string | null
}

export interface TransactionFilters {
  accountId?: string
  categoryId?: string
  uncategorized?: boolean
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
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value))
  }
  return api<Page<Transaction>>(`/transactions?${params}`)
}
export const createTransaction = (input: TransactionInput) =>
  api<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(input) })
export const updateTransaction = (id: string, input: Partial<TransactionInput>) =>
  api<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteTransaction = (id: string) =>
  api<void>(`/transactions/${id}`, { method: 'DELETE' })

export const bulkCategorize = (transactionIds: string[], categoryId: string | null) =>
  api<{ updated: number }>('/transactions/bulk-categorize', {
    method: 'POST',
    body: JSON.stringify({ transactionIds, categoryId }),
  })
export const applyRules = () => api<{ updated: number }>('/transactions/apply-rules', { method: 'POST' })

/** Everything matching the current filters (not just this page) as a CSV file. */
export const exportTransactions = (filters: Omit<TransactionFilters, 'page' | 'pageSize'>) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value))
  }
  return apiDownload(`/transactions/export?${params}`)
}
