import { api } from './client'

export type AccountType = 'bank' | 'cash' | 'credit_card'

export interface Account {
  id: string
  name: string
  type: AccountType
  currency: string
  openingBalance: number
  balance: number
  archivedAt: string | null
}

export interface AccountInput {
  name: string
  type: AccountType
  currency?: string
  openingBalance: number
}

const json = (body: unknown) => ({ body: JSON.stringify(body) })

export const listAccounts = (includeArchived = false) =>
  api<Account[]>(`/accounts?includeArchived=${includeArchived}`)
export const createAccount = (input: AccountInput) =>
  api<Account>('/accounts', { method: 'POST', ...json(input) })
export const updateAccount = (id: string, input: Partial<Omit<AccountInput, 'currency'>>) =>
  api<Account>(`/accounts/${id}`, { method: 'PATCH', ...json(input) })
export const setAccountArchived = (id: string, archived: boolean) =>
  api<Account>(`/accounts/${id}/${archived ? 'archive' : 'unarchive'}`, { method: 'POST' })
