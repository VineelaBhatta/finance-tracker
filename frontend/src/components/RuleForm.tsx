import { type FormEvent, useState } from 'react'
import type { Category } from '../api/categories'
import type { MatchType, Rule, RuleInput } from '../api/rules'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

interface Props {
  rule?: Rule
  expense: Category[]
  income: Category[]
  onSubmit: (values: RuleInput) => Promise<void>
  onCancel: () => void
}

export default function RuleForm({ rule, expense, income, onSubmit, onCancel }: Props) {
  const [matchType, setMatchType] = useState<MatchType>(rule?.matchType ?? 'contains')
  const [pattern, setPattern] = useState(rule?.pattern ?? '')
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? expense[0]?.id ?? income[0]?.id ?? '')
  const [priority, setPriority] = useState(String(rule?.priority ?? 100))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handle(e: FormEvent) {
    e.preventDefault()
    const p = Number(priority)
    if (!Number.isInteger(p) || p < 1 || p > 10000) return setError('Priority must be a whole number from 1 to 10000.')
    setError(null)
    setBusy(true)
    try {
      await onSubmit({ matchType, pattern, categoryId, priority: p })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handle} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr]">
        <Field label="When the description">
          <select className={input} value={matchType} onChange={(e) => setMatchType(e.target.value as MatchType)}>
            <option value="contains">contains</option>
            <option value="starts_with">starts with</option>
          </select>
        </Field>
        <Field label="Text" hint="Not case-sensitive.">
          <input
            className={input}
            required
            autoFocus
            maxLength={100}
            placeholder="e.g. swiggy"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
          />
        </Field>
      </div>

      <Field label="Put it in category">
        <select className={input} required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <optgroup label="Expense">
            {expense.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Income">
            {income.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>

      <Field label="Priority" hint="1 is checked first. If two rules match, the lower number wins.">
        <input className={`${input} w-32`} inputMode="numeric" value={priority} onChange={(e) => setPriority(e.target.value)} />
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
          {busy ? 'Saving…' : rule ? 'Save changes' : 'Create rule'}
        </button>
      </div>
    </form>
  )
}
