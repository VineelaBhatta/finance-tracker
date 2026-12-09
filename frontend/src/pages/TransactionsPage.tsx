import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listAccounts } from '../api/accounts'
import { listRules } from '../api/rules'
import {
  type Transaction,
  type TransactionInput,
  applyRules,
  bulkCategorize,
  createTransaction,
  deleteTransaction,
  exportTransactions,
  listTransactions,
  updateTransaction,
} from '../api/transactions'
import CategoryBadge from '../components/CategoryBadge'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import TransactionForm from '../components/TransactionForm'
import { card, iconButton, input, primaryButton, secondaryButton } from '../components/ui'
import { useCategories } from '../hooks/useCategories'
import { useDebounce } from '../hooks/useDebounce'
import { formatDate } from '../lib/date'
import { formatMoney } from '../lib/money'

const PAGE_SIZE = 15
const UNCATEGORISED = 'none'

export default function TransactionsPage() {
  const qc = useQueryClient()
  const [accountId, setAccountId] = useState('')
  const [category, setCategory] = useState('') // '' = all, 'none' = uncategorised, otherwise an id
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Transaction | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkCategory, setBulkCategory] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const q = useDebounce(search.trim())

  // Archived accounts are included so old transactions still show their account name and currency.
  const accountsQuery = useQuery({ queryKey: ['accounts', true], queryFn: () => listAccounts(true) })
  const allAccounts = accountsQuery.data ?? []
  const activeAccounts = allAccounts.filter((a) => !a.archivedAt)
  const byId = new Map(allAccounts.map((a) => [a.id, a]))
  const { byId: categoryById, expense, income } = useCategories()
  const rulesQuery = useQuery({ queryKey: ['rules'], queryFn: listRules })

  const filters = {
    accountId,
    categoryId: category && category !== UNCATEGORISED ? category : undefined,
    uncategorized: category === UNCATEGORISED,
    from,
    to,
    q,
    page,
    pageSize: PAGE_SIZE,
  }
  const txQuery = useQuery({
    queryKey: ['transactions', filters],
    queryFn: () => listTransactions(filters),
    placeholderData: keepPreviousData,
  })

  // Transactions, balances and category counts all change together.
  const refresh = () => {
    for (const key of ['transactions', 'accounts', 'categories', 'budgets']) qc.invalidateQueries({ queryKey: [key] })
  }
  const flash = (message: string) => {
    setNotice(message)
    setTimeout(() => setNotice(null), 5000)
  }

  const save = useMutation({
    mutationFn: (values: TransactionInput) =>
      editing && editing !== 'new' ? updateTransaction(editing.id, values) : createTransaction(values),
    onSuccess: () => {
      refresh()
      setEditing(null)
    },
  })
  const remove = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: () => {
      refresh()
      setDeleting(null)
    },
  })
  const bulk = useMutation({
    mutationFn: ({ ids, categoryId }: { ids: string[]; categoryId: string | null }) => bulkCategorize(ids, categoryId),
    onSuccess: ({ updated }) => {
      refresh()
      setSelected(new Set())
      setBulkCategory('')
      flash(`${updated} transaction${updated === 1 ? '' : 's'} updated.`)
    },
  })
  const apply = useMutation({
    mutationFn: applyRules,
    onSuccess: ({ updated }) => {
      refresh()
      flash(updated === 0 ? 'Rules are already applied everywhere.' : `Rules applied: ${updated} transaction${updated === 1 ? '' : 's'} updated.`)
    },
  })

  // Downloads everything matching the current filters, not just the page on screen.
  const exportCsv = useMutation({
    mutationFn: async () => {
      const blob = await exportTransactions({ accountId, categoryId: filters.categoryId, uncategorized: filters.uncategorized, from, to, q })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `transactions-${new Date().toLocaleDateString('en-CA')}.csv`
      link.click()
      URL.revokeObjectURL(url)
    },
  })

  const onFilter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
    setSelected(new Set())
  }
  const goPage = (n: number) => {
    setPage(n)
    setSelected(new Set())
  }
  const hasFilters = !!(accountId || category || from || to || search)
  const clearFilters = () => {
    setAccountId('')
    setCategory('')
    setFrom('')
    setTo('')
    setSearch('')
    goPage(1)
  }

  const items = txQuery.data?.items ?? []
  const total = txQuery.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const last = Math.min(page * PAGE_SIZE, total)
  const allOnPageSelected = items.length > 0 && items.every((t) => selected.has(t.id))
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const categoryOptions = (
    <>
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
    </>
  )

  if (accountsQuery.isSuccess && allAccounts.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Transactions" />
        <div className={card}>
          <EmptyState
            icon={ArrowLeftRight}
            title="Create an account first"
            text="Transactions belong to an account. Add one, then come back to record your spending."
            action={
              <Link to="/accounts" className={primaryButton}>
                Go to Accounts
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        subtitle="Every rupee in and out, newest first."
        action={
          <div className="flex flex-wrap gap-2">
            <button className={secondaryButton} disabled={exportCsv.isPending} onClick={() => exportCsv.mutate()} title="Download the transactions matching your filters as a CSV file">
              <Download size={16} /> {exportCsv.isPending ? 'Exporting…' : 'Export CSV'}
            </button>
            <button className={secondaryButton} disabled={apply.isPending} onClick={() => apply.mutate()} title="Re-run your rules on uncategorised transactions">
              <Sparkles size={16} /> {apply.isPending ? 'Applying…' : 'Apply rules'}
            </button>
            <button className={primaryButton} disabled={activeAccounts.length === 0} onClick={() => setEditing('new')}>
              <Plus size={16} /> Add transaction
            </button>
          </div>
        }
      />

      {exportCsv.isError && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{exportCsv.error.message}</p>}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {notice}
        </p>
      )}

      {/* Filters */}
      <div className={`${card} grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <select className={input} aria-label="Account" value={accountId} onChange={(e) => onFilter(setAccountId)(e.target.value)}>
          <option value="">All accounts</option>
          {allAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select className={input} aria-label="Category" value={category} onChange={(e) => onFilter(setCategory)(e.target.value)}>
          <option value="">All categories</option>
          <option value={UNCATEGORISED}>Uncategorised</option>
          {categoryOptions}
        </select>
        <input className={input} type="date" aria-label="From date" value={from} onChange={(e) => onFilter(setFrom)(e.target.value)} />
        <input className={input} type="date" aria-label="To date" value={to} onChange={(e) => onFilter(setTo)(e.target.value)} />
        <div className="relative sm:col-span-2 lg:col-span-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className={`${input} pl-9`}
            type="search"
            placeholder="Search description…"
            value={search}
            onChange={(e) => onFilter(setSearch)(e.target.value)}
          />
        </div>
        {hasFilters && (
          <button className={secondaryButton} onClick={clearFilters}>
            <X size={16} /> Clear filters
          </button>
        )}
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-indigo-600 px-4 py-3 text-sm text-white shadow-sm">
          <span className="font-medium">{selected.size} selected</span>
          <select
            aria-label="Category for selected"
            className="rounded-lg border-0 bg-white px-3 py-1.5 text-sm text-slate-900"
            value={bulkCategory}
            onChange={(e) => setBulkCategory(e.target.value)}
          >
            <option value="">Choose a category…</option>
            <option value={UNCATEGORISED}>Clear category</option>
            {categoryOptions}
          </select>
          <button
            className="rounded-lg bg-white px-3 py-1.5 font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
            disabled={!bulkCategory || bulk.isPending}
            onClick={() =>
              bulk.mutate({ ids: [...selected], categoryId: bulkCategory === UNCATEGORISED ? null : bulkCategory })
            }
          >
            {bulk.isPending ? 'Applying…' : 'Apply'}
          </button>
          <button className="ml-auto rounded-lg px-3 py-1.5 hover:bg-white/10" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      {txQuery.isError && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load transactions.</p>}

      {/* Table */}
      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-5 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allOnPageSelected}
                    onChange={() => setSelected(allOnPageSelected ? new Set() : new Set(items.map((t) => t.id)))}
                  />
                </th>
                <th className="px-3 py-3 font-medium">Date</th>
                <th className="px-3 py-3 font-medium">Description</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium">Account</th>
                <th className="px-3 py-3 text-right font-medium">Amount</th>
                <th className="w-24 px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txQuery.isPending &&
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-5 py-3">
                      <div className="h-5 animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))}
              {items.map((t) => {
                const account = byId.get(t.accountId)
                const cat = t.categoryId ? categoryById.get(t.categoryId) : undefined
                const income = t.amount > 0
                return (
                  <tr key={t.id} className={`group transition hover:bg-slate-50/70 ${selected.has(t.id) ? 'bg-indigo-50/60' : ''}`}>
                    <td className="px-5 py-3.5">
                      <input type="checkbox" aria-label={`Select ${t.description}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-slate-500">{formatDate(t.date)}</td>
                    <td className="px-3 py-3.5">
                      <p className="font-medium text-slate-900">{t.description}</p>
                      {t.notes && <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">{t.notes}</p>}
                    </td>
                    <td className="px-3 py-3.5">
                      {cat ? (
                        <span title={t.categorySource === 'rule' ? 'Set by a rule' : 'Set by you'}>
                          <CategoryBadge name={cat.name} color={cat.color} />
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Uncategorised</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-slate-600">{account?.name ?? '—'}</td>
                    <td className={`whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular-nums ${income ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {income ? '+' : ''}
                      {formatMoney(t.amount, account?.currency ?? 'INR')}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1 opacity-60 transition group-hover:opacity-100">
                        <button className={iconButton} aria-label={`Edit ${t.description}`} title="Edit" onClick={() => setEditing(t)}>
                          <Pencil size={16} />
                        </button>
                        <button className={iconButton} aria-label={`Delete ${t.description}`} title="Delete" onClick={() => setDeleting(t)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {txQuery.isSuccess && items.length === 0 && (
          <EmptyState
            icon={hasFilters ? Search : ArrowLeftRight}
            title={hasFilters ? 'No matching transactions' : 'No transactions yet'}
            text={hasFilters ? 'Try changing or clearing your filters.' : 'Add your first transaction to see it here.'}
            action={
              hasFilters ? (
                <button className={secondaryButton} onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button className={primaryButton} onClick={() => setEditing('new')}>
                  <Plus size={16} /> Add transaction
                </button>
              )
            }
          />
        )}

        {total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-600">
            <span>
              Showing {first}–{last} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button className={secondaryButton} disabled={page <= 1} onClick={() => goPage(page - 1)} aria-label="Previous page">
                <ChevronLeft size={16} />
              </button>
              <span className="tabular-nums">
                {page} / {pages}
              </span>
              <button className={secondaryButton} disabled={page >= pages} onClick={() => goPage(page + 1)} aria-label="Next page">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'New transaction' : 'Edit transaction'} onClose={() => setEditing(null)}>
          <TransactionForm
            accounts={editing === 'new' ? activeAccounts : allAccounts}
            expense={expense}
            income={income}
            hasRules={rulesQuery.isSuccess ? rulesQuery.data.length > 0 : undefined}
            transaction={editing === 'new' ? undefined : editing}
            onSubmit={async (values) => {
              await save.mutateAsync(values)
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete transaction?"
          confirmLabel="Delete"
          busy={remove.isPending}
          onConfirm={() => remove.mutate(deleting.id)}
          onCancel={() => setDeleting(null)}
        >
          “{deleting.description}” will be removed and the account balance will update. This can’t be undone.
        </ConfirmDialog>
      )}
    </div>
  )
}
