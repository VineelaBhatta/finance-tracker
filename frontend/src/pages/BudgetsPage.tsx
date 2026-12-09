import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { type Budget, type BudgetInput, createBudget, deleteBudget, listBudgets, updateBudget } from '../api/budgets'
import { listAccounts } from '../api/accounts'
import BudgetForm from '../components/BudgetForm'
import BudgetMeter, { StatusLabel } from '../components/BudgetMeter'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { card, iconButton, input, primaryButton } from '../components/ui'
import { useCategories } from '../hooks/useCategories'
import { formatMoney, formatWhole } from '../lib/money'

const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7)
const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}

export default function BudgetsPage() {
  const qc = useQueryClient()
  const current = thisMonth()
  const [month, setMonth] = useState(current)
  const [currency, setCurrency] = useState('')
  const [editing, setEditing] = useState<Budget | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Budget | null>(null)

  const { data, isPending, isError } = useQuery({ queryKey: ['budgets', 'list', month], queryFn: () => listBudgets(month) })
  const accounts = useQuery({ queryKey: ['accounts', false], queryFn: () => listAccounts(false) })
  const { expense } = useCategories()

  const currencies = [...new Set((data ?? []).map((b) => b.currency))]
  const shown = (data ?? []).filter((b) => !currency || b.currency === currency)
  const defaultCurrency = accounts.data?.[0]?.currency ?? 'INR'
  // A budget exists per category and currency, so hide categories that already have one in the default currency.
  const taken = new Set((data ?? []).filter((b) => b.currency === defaultCurrency).map((b) => b.categoryId))
  const available = expense.filter((c) => !taken.has(c.id))
  const overallTaken = taken.has(null)

  const refresh = () => qc.invalidateQueries({ queryKey: ['budgets'] })
  const save = useMutation({
    mutationFn: (values: BudgetInput) =>
      editing && editing !== 'new' ? updateBudget(editing.id, values) : createBudget(values),
    onSuccess: () => {
      refresh()
      setEditing(null)
    },
  })
  const remove = useMutation({
    mutationFn: deleteBudget,
    onSuccess: () => {
      refresh()
      setDeleting(null)
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        subtitle="Set a monthly limit and see how much of it you have used."
        action={
          <button className={primaryButton} onClick={() => setEditing('new')}>
            <Plus size={16} /> Add budget
          </button>
        }
      />

      {/* One filter row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button className={iconButton} aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-36 text-center text-sm font-medium text-slate-900">{monthLabel(month)}</span>
          <button
            className={`${iconButton} disabled:opacity-30`}
            aria-label="Next month"
            disabled={month >= current}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        {currencies.length > 1 && (
          <select className={`${input} w-auto`} aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="">All currencies</option>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        {month !== current && (
          <button className="text-sm font-medium text-indigo-600 hover:underline" onClick={() => setMonth(current)}>
            Back to this month
          </button>
        )}
      </div>

      {isError && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load budgets.</p>}
      {isPending && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className={`${card} h-40 animate-pulse`} />
          ))}
        </div>
      )}

      {data?.length === 0 && (
        <div className={card}>
          <EmptyState
            icon={Target}
            title="No budgets yet"
            text="Pick a category, such as Food or Transport, and set how much you want to spend on it each month. Or set one overall limit."
            action={
              <button className={primaryButton} onClick={() => setEditing('new')}>
                <Plus size={16} /> Create your first budget
              </button>
            }
          />
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {shown.map((b) => (
          <li key={b.id} className={`${card} space-y-3 p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 truncate font-medium text-slate-900">
                  {b.categoryColor && <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: b.categoryColor }} />}
                  {b.categoryName ?? 'All spending'}
                </p>
                <div className="mt-1">
                  <StatusLabel status={b.status} />
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button className={iconButton} aria-label="Edit budget" title="Edit" onClick={() => setEditing(b)}>
                  <Pencil size={16} />
                </button>
                <button className={iconButton} aria-label="Delete budget" title="Delete" onClick={() => setDeleting(b)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            <BudgetMeter budget={b} />

            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-600">
                <span className="font-semibold text-slate-900">{formatMoney(b.spent, b.currency)}</span> of{' '}
                {formatMoney(b.amount, b.currency)}
              </span>
              <span className="tabular-nums text-slate-500">{b.percent}%</span>
            </div>

            <p className="text-sm text-slate-600">
              {b.remaining >= 0 ? (
                <>{formatMoney(b.remaining, b.currency)} left</>
              ) : (
                <span className="font-medium text-slate-900">{formatMoney(-b.remaining, b.currency)} over the limit</span>
              )}
            </p>

            {b.projected !== null && (
              <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                At this pace you will spend about <span className="font-medium text-slate-700">{formatWhole(b.projected, b.currency)}</span> by
                the end of the month
                {b.onPaceToExceed && <span className="font-medium text-slate-700">, which is over your limit</span>}.
              </p>
            )}
          </li>
        ))}
      </ul>

      {editing && (
        <Modal title={editing === 'new' ? 'New budget' : 'Edit budget'} onClose={() => setEditing(null)}>
          <BudgetForm
            key={editing === 'new' ? 'new' : editing.id}
            budget={editing === 'new' ? undefined : editing}
            categories={available}
            overallAvailable={!overallTaken}
            defaultCurrency={defaultCurrency}
            onSubmit={async (values) => {
              await save.mutateAsync(values)
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this budget?"
          confirmLabel="Delete"
          busy={remove.isPending}
          onConfirm={() => remove.mutate(deleting.id)}
          onCancel={() => setDeleting(null)}
        >
          The {deleting.categoryName ?? 'overall'} budget will stop tracking. Your transactions are not affected.
        </ConfirmDialog>
      )}
    </div>
  )
}
