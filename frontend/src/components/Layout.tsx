import { ArrowLeftRight, FileUp, LayoutDashboard, LogOut, PiggyBank, Tags, Target, Wallet } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useBudgetAlerts } from '../hooks/useBudgetAlerts'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: Target },
  { to: '/categories', label: 'Categories', icon: Tags },
  { to: '/imports', label: 'Import', icon: FileUp },
]

const link = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`

function AlertBadge({ count }: { count: number }) {
  return (
    <span
      className="ml-auto grid min-w-5 place-items-center rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white"
      aria-label={`${count} budget alert${count === 1 ? '' : 's'}`}
    >
      {count}
    </span>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
        <PiggyBank size={20} />
      </span>
      <span className="text-base font-semibold tracking-tight text-slate-900">Finance Tracker</span>
    </div>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const initial = user?.email.charAt(0).toUpperCase() ?? '?'
  const { alerts } = useBudgetAlerts()

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="px-2 py-2">
          <Brand />
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={link}>
              <Icon size={18} />
              {label}
              {to === '/budgets' && alerts.length > 0 && <AlertBadge count={alerts.length} />}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Top bar (mobile) */}
        <header className="border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center justify-between">
            <Brand />
            <button onClick={logout} aria-label="Sign out" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
              <LogOut size={18} />
            </button>
          </div>
          <nav className="mt-3 flex gap-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={link}>
                <Icon size={16} />
                {label}
                {to === '/budgets' && alerts.length > 0 && <AlertBadge count={alerts.length} />}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
