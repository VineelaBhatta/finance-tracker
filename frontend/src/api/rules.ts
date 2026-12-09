import { api } from './client'

export type MatchType = 'contains' | 'starts_with'

export interface Rule {
  id: string
  categoryId: string
  matchType: MatchType
  pattern: string
  priority: number
}

export interface RuleInput {
  categoryId: string
  matchType: MatchType
  pattern: string
  priority: number
}

export const listRules = () => api<Rule[]>('/rules')
export const createRule = (input: RuleInput) =>
  api<Rule>('/rules', { method: 'POST', body: JSON.stringify(input) })
export const updateRule = (id: string, input: Partial<RuleInput>) =>
  api<Rule>(`/rules/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteRule = (id: string) => api<void>(`/rules/${id}`, { method: 'DELETE' })
