import { useQuery } from '@tanstack/react-query'
import { getDemoStatus } from '../api/demo'

/** Whether the server offers the public "Try the demo" sign-in. Fails closed: if unsure, the button stays hidden. */
export function useDemoStatus() {
  const { data } = useQuery({ queryKey: ['demo-status'], queryFn: getDemoStatus, retry: false, staleTime: 5 * 60_000 })
  return data?.enabled ?? false
}
