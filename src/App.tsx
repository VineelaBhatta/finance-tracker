import { useQuery } from '@tanstack/react-query'
import { getHealth } from './api'

export default function App() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    retry: false,
  })

  const label = isPending ? 'checking…' : isError ? 'API unreachable' : `API ${data.status}`
  const color = isError ? 'text-red-600' : 'text-emerald-600'

  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-2">
      <h1 className="text-3xl font-semibold text-slate-900">Finance Tracker</h1>
      <p className={`text-sm ${isPending ? 'text-slate-500' : color}`}>{label}</p>
    </main>
  )
}
