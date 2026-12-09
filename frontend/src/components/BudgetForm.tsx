import { type FormEvent, useState } from 'react'
import type { Budget, BudgetInput } from '../api/budgets'
import type { Category } from '../api/categories'
import { minorToInput, parseToMinor } from '../lib/money'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

interface Props {
  budget?: Budget
  categories: Category[] // expense categories that don't have a budget yet
  overallAvailable: boolean
  defaultCurrency: string
  onSubmit: (values: BudgetInput) => Promise<void>
  onCancel: () => void
}

const OVERALL = 'overall'

export default function BudgetForm({ budget, categories, overallAvailable, defaultCurrency, onSubmit, onCancel }: Props) {
  const editing = !!budget
  const [target, setTarget] = useState(budget ? (budget.categoryId ?? OVERALL) : (categories[0]?.id ?? (overallAvailable ? OVERALL : '')))
  const [currency, setCurrency] = useState(budget?.currency ?? defaultCurrency)
  const [amount, setAmount] = useState(budget ? minorToInput(budget.amount, budget.currency) : '')
  const [threshold, setThreshold] = useState(String(budget?.alertThreshold ?? 80))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handle(e: FormEvent) {
    e.preventDefault()
    if (!target) return setError('Every category already has a budget in this currency.')
    const minor = parseToMinor(amount, currency)
    const pct = Number(threshold)
    if (minor === null || minor <= 0) return setError('Enter a monthly limit above zero, e.g. 15000')
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) return setError('The alert level must be a whole number from 1 to 100.')
    setError(null)
    setBusy(true)
    try {
      await onSubmit({
        ...(editing ? {} : { categoryId: target === OVERALL ? null : target, currency }),
        amount: minor,
        alertThreshold: pct,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handle} className="space-y-4">
      <Field label="Applies to" hint={editing ? 'Fixed once created. Delete the budget to change it.' : undefined}>
        <select className={input} value={target} disabled={editing} onChange={(e) => setTarget(e.target.value)}>
          {(overallAvailable || budget?.categoryId === null) && <option value={OVERALL}>All spending (overall budget)</option>}
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
        <Field label="Monthly limit" hint="Resets on the 1st of every month.">
          <input
            className={`${input} text-lg font-semibold`}
            inputMode="decimal"
            required
            autoFocus
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Currency">
          <input
            className={input}
            required
            maxLength={3}
            disabled={editing}
            value={currency}
            onChange={(e) => setCurrency(e.target.value.toUpperCase())}
          />
        </Field>
      </div>

      <Field label="Alert me at (% of the limit)" hint="You'll see a warning once spending reaches this level.">
        <input className={`${input} w-28`} inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
      </Field>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Create budget'}
        </button>
      </div>
    </form>
  )
}
