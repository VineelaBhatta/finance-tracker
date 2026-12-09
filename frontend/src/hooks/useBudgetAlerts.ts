import { useQuery } from '@tanstack/react-query'
import { listBudgetAlerts } from '../api/budgets'

/** Budgets at or past their alert threshold this month. Refreshes every minute and after spending changes. */
export function useBudgetAlerts() {
  const query = useQuery({ queryKey: ['budgets', 'alerts'], queryFn: listBudgetAlerts, refetchInterval: 60_000 })
  return { ...query, alerts: query.data ?? [] }
}
