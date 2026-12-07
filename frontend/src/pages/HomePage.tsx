import { useQuery } from '@tanstack/react-query'
import { api, type User } from '../api/client'
import { useAuth } from '../hooks/useAuth'

export default function HomePage() {
  const { logout } = useAuth()
  // Reads /me through the authenticated client, which proves the token and refresh flow end to end.
  const { data } = useQuery({ queryKey: ['me'], queryFn: () => api<User>('/me') })

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between bg-white px-6 py-3 shadow-sm">
        <span className="font-semibold text-slate-900">Finance Tracker</span>
        <div className="flex items-center gap-4 text-sm text-slate-600">
          <span>{data?.email}</span>
          <button onClick={logout} className="rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100">
            Sign out
          </button>
        </div>
      </header>
      <section className="p-6 text-slate-700">Dashboard coming in later phases.</section>
    </main>
  )
}
