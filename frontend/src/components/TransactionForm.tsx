import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Account } from '../api/accounts'
import type { Category } from '../api/categories'
import type { Transaction, TransactionInput } from '../api/transactions'
import { minorToInput, parseToMinor } from '../lib/money'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

interface Props {
  accounts: Account[]
  expense: Category[]
  income: Category[]
  /** false = the user has no rules yet, so "Auto" can't categorise anything. Omit while still loading. */
  hasRules?: boolean
  transaction?: Transaction
  onSubmit: (values: TransactionInput) => Promise<void>
  onCancel: () => void
}

const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in local time

export default function TransactionForm({ accounts, expense, income, hasRules, transaction, onSubmit, onCancel }: Props) {
  const initialAccount = accounts.find((a) => a.id === transaction?.accountId) ?? accounts[0]
  const [accountId, setAccountId] = useState(initialAccount?.id ?? '')
  const [date, setDate] = useState(transaction?.date ?? today())
  const [kind, setKind] = useState<'expense' | 'income'>(
    transaction && transaction.amount > 0 ? 'income' : 'expense',
  )
  const [amount, setAmount] = useState(
    transaction && initialAccount ? minorToInput(transaction.amount, initialAccount.currency) : '',
  )
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  // '' means "Auto": let the rules decide. Only a manual choice is shown as selected, so saving an
  // edit never silently turns a rule-assigned category into a manual one.
  const [categoryId, setCategoryId] = useState(
    transaction?.categorySource === 'manual' ? (transaction.categoryId ?? '') : '',
  )
  const ruleCategory =
    transaction?.categorySource === 'rule'
      ? [...expense, ...income].find((c) => c.id === transaction.categoryId)
      : undefined
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const currency = accounts.find((a) => a.id === accountId)?.currency ?? 'INR'

  async function handle(e: FormEvent) {
    e.preventDefault()
    const minor = parseToMinor(amount, currency)
    if (minor === null || minor <= 0) {
      return setError('Enter a positive amount, e.g. 1200.50 (no more decimals than the currency allows).')
    }
    setError(null)
    setBusy(true)
    try {
      await onSubmit({
        accountId,
        date,
        amount: kind === 'expense' ? -minor : minor,
        description,
        notes: notes || undefined,
        // New: omit for auto. Edit: null hands control back to the rules.
        categoryId: categoryId || (transaction ? null : undefined),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  const seg = (active: boolean, tone: 'rose' | 'emerald') =>
    `flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition ${
      active
        ? tone === 'rose'
          ? 'bg-rose-600 text-white shadow-sm'
          : 'bg-emerald-600 text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-200'
    }`

  return (
    <form onSubmit={handle} className="space-y-4">
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Transaction type">
        <button type="button" className={seg(kind === 'expense', 'rose')} onClick={() => setKind('expense')}>
          Expense
        </button>
        <button type="button" className={seg(kind === 'income', 'emerald')} onClick={() => setKind('income')}>
          Income
        </button>
      </div>

      <Field label={`Amount (${currency})`}>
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

      <Field label="Description">
        <input
          className={input}
          required
          maxLength={255}
          placeholder="e.g. Groceries"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account">
          <select className={input} required value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input className={input} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <Field
        label="Category"
        hint={
          ruleCategory ? (
            `Currently set by a rule: ${ruleCategory.name}.`
          ) : hasRules === false ? (
            <>
              You have no rules yet, so Auto leaves it uncategorised.{' '}
              <Link to="/categories" className="font-medium text-indigo-600 hover:underline">
                Add a rule
              </Link>{' '}
              or pick a category here.
            </>
          ) : (
            'Auto uses your rules; pick one to set it yourself.'
          )
        }
      >
        <select className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Auto (use rules)</option>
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

      <Field label="Notes (optional)">
        <input className={input} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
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
          {busy ? 'Saving…' : transaction ? 'Save changes' : 'Add transaction'}
        </button>
      </div>
    </form>
  )
}
