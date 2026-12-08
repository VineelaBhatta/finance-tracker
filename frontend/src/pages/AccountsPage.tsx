import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  Banknote,
  CreditCard,
  Landmark,
  type LucideIcon,
  Pencil,
  Plus,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import {
  type Account,
  type AccountInput,
  type AccountType,
  createAccount,
  listAccounts,
  setAccountArchived,
  updateAccount,
} from '../api/accounts'
import AccountForm from '../components/AccountForm'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { card, iconButton, primaryButton } from '../components/ui'
import { formatMoney } from '../lib/money'

const TYPE_META: Record<AccountType, { label: string; icon: LucideIcon; tone: string }> = {
  bank: { label: 'Bank account', icon: Landmark, tone: 'bg-indigo-50 text-indigo-600' },
  cash: { label: 'Cash', icon: Banknote, tone: 'bg-emerald-50 text-emerald-600' },
  credit_card: { label: 'Credit card', icon: CreditCard, tone: 'bg-amber-50 text-amber-600' },
}

export default function AccountsPage() {
  const qc = useQueryClient()
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Account | 'new' | null>(null)

  const { data, isPending, isError } = useQuery({
    queryKey: ['accounts', showArchived],
    queryFn: () => listAccounts(showArchived),
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['accounts'] })
  const save = useMutation({
    mutationFn: (values: AccountInput) =>
      editing && editing !== 'new' ? updateAccount(editing.id, values) : createAccount(values),
    onSuccess: () => {
      refresh()
      setEditing(null)
    },
  })
  const archive = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => setAccountArchived(id, archived),
    onSuccess: refresh,
  })

  // Net worth per currency across active accounts (currencies are never mixed).
  const active = (data ?? []).filter((a) => !a.archivedAt)
  const totals = new Map<string, number>()
  for (const a of active) totals.set(a.currency, (totals.get(a.currency) ?? 0) + a.balance)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts"
        subtitle="Where your money lives. Balances update as you add transactions."
        action={
          <button className={primaryButton} onClick={() => setEditing('new')}>
            <Plus size={16} /> Add account
          </button>
        }
      />

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`${card} p-5 sm:col-span-2`}>
          <p className="text-sm font-medium text-slate-500">Total balance</p>
          {isPending ? (
            <div className="mt-3 h-9 w-48 animate-pulse rounded-md bg-slate-100" />
          ) : totals.size === 0 ? (
            <p className="mt-2 text-3xl font-semibold text-slate-300">—</p>
          ) : (
            <div className="mt-2 space-y-1">
              {[...totals].map(([currency, total]) => (
                <p
                  key={currency}
                  className={`text-3xl font-semibold tracking-tight ${total < 0 ? 'text-rose-600' : 'text-slate-900'}`}
                >
                  {formatMoney(total, currency)}
                </p>
              ))}
            </div>
          )}
        </div>
        <div className={`${card} p-5`}>
          <p className="text-sm font-medium text-slate-500">Active accounts</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {isPending ? '–' : active.length}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your accounts</h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived
        </label>
      </div>

      {isError && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load accounts.</p>}

      {isPending && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className={`${card} h-32 animate-pulse`} />
          ))}
        </div>
      )}

      {data?.length === 0 && (
        <div className={card}>
          <EmptyState
            icon={Wallet}
            title="No accounts yet"
            text="Add your first bank account, wallet or credit card to start tracking."
            action={
              <button className={primaryButton} onClick={() => setEditing('new')}>
                <Plus size={16} /> Add account
              </button>
            }
          />
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {data?.map((a) => {
          const meta = TYPE_META[a.type]
          const Icon = meta.icon
          return (
            <li key={a.id} className={`${card} p-5 transition hover:shadow-md ${a.archivedAt ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${meta.tone}`}>
                  <Icon size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{a.name}</p>
                  <p className="text-xs text-slate-500">
                    {meta.label} · {a.currency}
                    {a.archivedAt && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        Archived
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <p
                className={`mt-4 text-2xl font-semibold tracking-tight ${a.balance < 0 ? 'text-rose-600' : 'text-slate-900'}`}
              >
                {formatMoney(a.balance, a.currency)}
              </p>
              <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-3">
                <button className={iconButton} aria-label={`Edit ${a.name}`} title="Edit" onClick={() => setEditing(a)}>
                  <Pencil size={16} />
                </button>
                <button
                  className={iconButton}
                  aria-label={`${a.archivedAt ? 'Unarchive' : 'Archive'} ${a.name}`}
                  title={a.archivedAt ? 'Unarchive' : 'Archive'}
                  onClick={() => archive.mutate({ id: a.id, archived: !a.archivedAt })}
                >
                  {a.archivedAt ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {editing && (
        <Modal title={editing === 'new' ? 'New account' : 'Edit account'} onClose={() => setEditing(null)}>
          <AccountForm
            account={editing === 'new' ? undefined : editing}
            onSubmit={async (values) => {
              await save.mutateAsync(values)
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  )
}
