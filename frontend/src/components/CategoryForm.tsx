import { type FormEvent, useState } from 'react'
import type { Category, CategoryInput, CategoryType } from '../api/categories'
import Field from './Field'
import { input, primaryButton, secondaryButton } from './ui'

const PALETTE = [
  '#f97316', '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
  '#6366f1', '#a855f7', '#ec4899', '#ef4444', '#eab308', '#64748b',
]

interface Props {
  category?: Category
  onSubmit: (values: CategoryInput) => Promise<void>
  onCancel: () => void
}

export default function CategoryForm({ category, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(category?.name ?? '')
  const [type, setType] = useState<CategoryType>(category?.type ?? 'expense')
  const [color, setColor] = useState(category?.color ?? PALETTE[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handle(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await onSubmit({ name, type, color })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handle} className="space-y-4">
      <Field label="Name">
        <input
          className={input}
          required
          autoFocus
          maxLength={60}
          placeholder="e.g. Subscriptions"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Type</span>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Category type">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium capitalize transition ${
                type === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Colour</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              onClick={() => setColor(c)}
              className={`size-8 rounded-full ring-offset-2 transition ${color === c ? 'ring-2 ring-slate-900' : 'hover:scale-110'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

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
          {busy ? 'Saving…' : category ? 'Save changes' : 'Create category'}
        </button>
      </div>
    </form>
  )
}
