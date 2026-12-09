import { useQuery } from '@tanstack/react-query'
import { listCategories } from '../api/categories'

export function useCategories() {
  const query = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const categories = query.data ?? []
  return {
    ...query,
    categories,
    byId: new Map(categories.map((c) => [c.id, c])),
    expense: categories.filter((c) => c.type === 'expense'),
    income: categories.filter((c) => c.type === 'income'),
  }
}
