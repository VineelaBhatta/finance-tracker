import { type FormEvent, useState } from 'react'
import type { Account, AccountInput, AccountType } from '../api/accounts'
import { minorToInput, parseToMinor } from '../lib/money'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

interface Props {
  account?: Account
  onSubmit: (values: AccountInput) => Promise<void>
  onCancel: () => void
}

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'bank', label: 'Bank account' },
  { value: 'cash', label: 'Cash' },
  { value: 'credit_card', label: 'Credit card' },
]

export default function AccountForm({ account, onSubmit, onCancel }: Props) {
  const editing = !!account
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank')
  const [currency, setCurrency] = useState(account?.currency ?? 'INR')
  const [opening, setOpening] = useState(
    account ? minorToInput(account.openingBalance, account.currency) : '0',
  )
  const [owed, setOwed] = useState((account?.openingBalance ?? 0) < 0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handle(e: FormEvent) {
    e.preventDefault()
    const minor = parseToMinor(opening, currency)
    if (minor === null || minor < 0) return setError('Enter a valid opening balance, e.g. 1500.00')
    setError(null)
    setBusy(true)
    try {
      await onSubmit({
        name,
        type,
        ...(editing ? {} : { currency }),
        openingBalance: owed ? -minor : minor,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handle} className="space-y-4">
      <Field label="Account name">
        <input
          className={input}
          required
          maxLength={100}
          autoFocus
          placeholder="e.g. HDFC Savings"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <select className={input} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Currency" hint={editing ? 'Fixed once the account is created.' : undefined}>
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
      <Field label="Opening balance" hint="What the account held before your first transaction here.">
        <input
          className={input}
          inputMode="decimal"
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
        />
      </Field>
      {type === 'credit_card' && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={owed} onChange={(e) => setOwed(e.target.checked)} />
          The opening balance is an amount I owe
        </label>
      )}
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
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Create account'}
        </button>
      </div>
    </form>
  )
}
