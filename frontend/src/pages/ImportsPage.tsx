import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUp, Plus, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listAccounts } from '../api/accounts'
import { type ImportRecord, listImports, rollbackImport } from '../api/imports'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { card, iconButton, primaryButton } from '../components/ui'

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function ImportsPage() {
  const qc = useQueryClient()
  const [details, setDetails] = useState<ImportRecord | null>(null)
  const [rollingBack, setRollingBack] = useState<ImportRecord | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Poll while any import is still running so progress updates without a refresh.
  const { data, isPending, isError } = useQuery({
    queryKey: ['imports'],
    queryFn: listImports,
    refetchInterval: (query) =>
      query.state.data?.some((i) => i.status === 'pending' || i.status === 'processing') ? 1500 : false,
  })
  const accounts = useQuery({ queryKey: ['accounts', true], queryFn: () => listAccounts(true) })
  const accountName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))

  const rollback = useMutation({
    mutationFn: (id: string) => rollbackImport(id),
    onSuccess: ({ deleted }) => {
      for (const key of ['imports', 'transactions', 'accounts', 'categories', 'budgets']) qc.invalidateQueries({ queryKey: [key] })
      setRollingBack(null)
      setNotice(`Rolled back: ${deleted} transaction${deleted === 1 ? '' : 's'} removed.`)
      setTimeout(() => setNotice(null), 5000)
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import history"
        subtitle="Bring in transactions from a bank statement CSV. Every import can be rolled back."
        action={
          <Link to="/imports/new" className={primaryButton}>
            <Plus size={16} /> New import
          </Link>
        }
      />

      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {isError && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load imports.</p>}

      <div className={`${card} overflow-hidden`}>
        {isPending && <div className="m-5 h-12 animate-pulse rounded bg-slate-100" />}
        {data?.length === 0 && (
          <EmptyState
            icon={FileUp}
            title="No imports yet"
            text="Download a CSV statement from your bank, then import it here. Duplicates are skipped automatically."
            action={
              <Link to="/imports/new" className={primaryButton}>
                <Plus size={16} /> Import a statement
              </Link>
            }
          />
        )}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">File</th>
                  <th className="px-3 py-3 font-medium">Account</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Imported</th>
                  <th className="px-3 py-3 text-right font-medium">Duplicates</th>
                  <th className="px-3 py-3 text-right font-medium">Errors</th>
                  <th className="w-24 px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((i) => (
                  <tr key={i.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{i.filename}</p>
                      <p className="text-xs text-slate-500">{dateTime(i.createdAt)}</p>
                    </td>
                    <td className="px-3 py-3.5 text-slate-600">{accountName.get(i.accountId) ?? '—'}</td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={i.status} />
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-slate-900">
                      {i.importedCount}
                      <span className="text-slate-400"> / {i.totalRows}</span>
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-slate-600">{i.duplicateCount}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      {i.errorCount > 0 || i.failureReason ? (
                        <button className="font-medium text-rose-600 hover:underline" onClick={() => setDetails(i)}>
                          {i.failureReason ? 'Failed' : i.errorCount}
                        </button>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end">
                        {i.status === 'completed' && (
                          <button
                            className={iconButton}
                            aria-label={`Roll back ${i.filename}`}
                            title="Roll back"
                            onClick={() => setRollingBack(i)}
                          >
                            <Undo2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {details && (
        <Modal title={details.failureReason ? 'Import failed' : 'Rows that were skipped'} onClose={() => setDetails(null)}>
          {details.failureReason ? (
            <p className="text-sm text-rose-700">{details.failureReason}</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-600">
                {details.errorCount} row{details.errorCount === 1 ? '' : 's'} could not be imported
                {details.errorCount > details.errors.length ? ` (showing the first ${details.errors.length})` : ''}. The
                rest were imported normally.
              </p>
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-sm">
                {details.errors.map((e) => (
                  <li key={e.line} className="flex gap-3 px-3 py-2">
                    <span className="w-16 shrink-0 text-slate-400">Line {e.line}</span>
                    <span className="text-slate-700">{e.message}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Modal>
      )}

      {rollingBack && (
        <ConfirmDialog
          title="Roll back this import?"
          confirmLabel="Roll back"
          busy={rollback.isPending}
          onConfirm={() => rollback.mutate(rollingBack.id)}
          onCancel={() => setRollingBack(null)}
        >
          The {rollingBack.importedCount} transaction{rollingBack.importedCount === 1 ? '' : 's'} created by “
          {rollingBack.filename}” will be deleted, including any you have edited since. Transactions you added by hand
          are not affected. You can import the file again afterwards.
        </ConfirmDialog>
      )}
    </div>
  )
}
