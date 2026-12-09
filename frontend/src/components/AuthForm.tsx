import { ArrowLeftRight, Eye, EyeOff, PiggyBank, ShieldCheck, Sparkles, Wallet } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

interface Props {
  mode: 'login' | 'register'
  onSubmit: (email: string, password: string) => Promise<void>
  /** When given, shows "Try the demo": sign in to a throwaway account that already has sample data. */
  onDemo?: () => Promise<void>
}

const POINTS = [
  { icon: Wallet, text: 'All your accounts and balances in one place' },
  { icon: ArrowLeftRight, text: 'Track every rupee in and out' },
  { icon: ShieldCheck, text: 'Private by design: only you see your data' },
]

export default function AuthForm({ mode, onSubmit, onDemo }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isLogin = mode === 'login'

  async function demo() {
    if (!onDemo) return
    setError(null)
    setBusy(true)
    try {
      await onDemo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the demo')
      setBusy(false)
    }
  }

  async function handle(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await onSubmit(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="hidden flex-col justify-between bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-white/15">
            <PiggyBank size={22} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Finance Tracker</span>
        </div>
        <div>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Know where your money goes.
          </h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-indigo-100">
                <span className="grid size-8 place-items-center rounded-lg bg-white/10">
                  <Icon size={16} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-indigo-200">Personal finance, without the spreadsheet.</p>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-6 py-12">
        <form onSubmit={handle} className="w-full max-w-sm space-y-5">
          <div className="lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
              <PiggyBank size={22} />
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {isLogin ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {isLogin ? 'Sign in to continue to your dashboard.' : 'Start tracking your money in a minute.'}
            </p>
          </div>

          <Field label="Email">
            <input
              className={input}
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <Field label="Password" hint={!isLogin ? 'At least 8 characters.' : undefined}>
            <div className="relative">
              <input
                className={`${input} pr-10`}
                type={show ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                required
                minLength={isLogin ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-2 my-auto h-8 rounded-md p-1.5 text-slate-400 hover:text-slate-600"
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className={`${primaryButton} w-full py-2.5`}>
            {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>

          {onDemo && (
            <>
              <div className="flex items-center gap-3 text-xs text-slate-400" aria-hidden>
                <span className="h-px flex-1 bg-slate-200" />
                or
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              <button type="button" disabled={busy} onClick={demo} className={`${secondaryButton} w-full py-2.5`}>
                <Sparkles size={16} /> Try the demo with sample data
              </button>
            </>
          )}

          <p className="text-center text-sm text-slate-600">
            {isLogin ? (
              <>
                New here?{' '}
                <Link className="font-medium text-indigo-600 hover:underline" to="/register">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link className="font-medium text-indigo-600 hover:underline" to="/login">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </form>
      </main>
    </div>
  )
}
