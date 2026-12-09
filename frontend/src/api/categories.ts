import { api } from './client'

export type CategoryType = 'expense' | 'income'

export interface Category {
  id: string
  name: string
  type: CategoryType
  color: string
  transactionCount: number
  ruleCount: number
  budgetCount: number
}

export interface CategoryInput {
  name: string
  type: CategoryType
  color: string
}

export const listCategories = () => api<Category[]>('/categories')
export const createCategory = (input: CategoryInput) =>
  api<Category>('/categories', { method: 'POST', body: JSON.stringify(input) })
export const updateCategory = (id: string, input: Partial<CategoryInput>) =>
  api<Category>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
export const deleteCategory = (id: string) => api<void>(`/categories/${id}`, { method: 'DELETE' })
