import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, FileUp, Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { listAccounts } from '../api/accounts'
import {
  type ColumnMapping,
  DATE_FORMATS,
  type PreviewResult,
  createImport,
  previewImport,
} from '../api/imports'
import Field from '../components/Field'
import PageHeader from '../components/PageHeader'
import { card, input, primaryButton, secondaryButton } from '../components/ui'
import { formatDate } from '../lib/date'
import { formatMoney } from '../lib/money'

const STEPS = ['Upload', 'Map columns', 'Import']

function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-3 text-sm">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-3">
          <span
            className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${
              i < step ? 'bg-emerald-500 text-white' : i === step ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-500'
            }`}
          >
            {i < step ? <Check size={14} /> : i + 1}
          </span>
          <span className={i === step ? 'font-medium text-slate-900' : 'text-slate-500'}>{label}</span>
          {i < STEPS.length - 1 && <span className="h-px w-8 bg-slate-300" />}
        </li>
      ))}
    </ol>
  )
}

/** A mapping is usable once it names the columns its amount mode needs. */
const isComplete = (m: ColumnMapping) =>
  !!m.dateColumn &&
  !!m.descriptionColumn &&
  (m.amountMode === 'single' ? !!m.amountColumn : !!m.debitColumn && !!m.creditColumn)

export default function NewImportPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const [accountId, setAccountId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [step, setStep] = useState(0)
  const [first, setFirst] = useState<PreviewResult | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [error, setError] = useState<string | null>(null)

  const accounts = useQuery({ queryKey: ['accounts', false], queryFn: () => listAccounts(false) })
  const active = accounts.data ?? []
  const selectedAccount = active.find((a) => a.id === (accountId || active[0]?.id))
  const currency = selectedAccount?.currency ?? 'INR'

  // Step 1 -> 2: read the file and get a suggested mapping.
  const read = useMutation({
    mutationFn: () => previewImport(file!, selectedAccount!.id),
    onSuccess: (result) => {
      setFirst(result)
      setMapping(
        result.suggestedMapping ?? {
          dateColumn: result.headers[0] ?? '',
          descriptionColumn: result.headers[1] ?? '',
          dateFormat: 'DD/MM/YYYY',
          amountMode: 'single',
          amountColumn: '',
        },
      )
      setError(null)
      setStep(1)
    },
    onError: (e) => setError(e.message),
  })

  // Step 2: re-run the server-side parser whenever the mapping changes, so the preview is exactly what will be imported.
  const preview = useQuery({
    queryKey: ['import-preview', file?.name, file?.size, file?.lastModified, selectedAccount?.id, mapping],
    queryFn: () => previewImport(file!, selectedAccount!.id, mapping!),
    enabled: step === 1 && !!file && !!selectedAccount && !!mapping && isComplete(mapping),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const start = useMutation({
    mutationFn: () => createImport(file!, selectedAccount!.id, mapping!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['imports'] })
      navigate('/imports')
    },
    onError: (e) => setError(e.message),
  })

  const set = (patch: Partial<ColumnMapping>) => setMapping((m) => (m ? { ...m, ...patch } : m))
  const headers = first?.headers ?? []
  const columnSelect = (label: string, value: string | undefined, onChange: (v: string) => void) => (
    <Field label={label}>
      <select className={input} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a column…</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
    </Field>
  )

  const parsed = preview.data?.parsed
  const canImport = !!parsed && parsed.validCount > 0 && !preview.isFetching && !start.isPending

  return (
    <div className="space-y-6">
      <Link to="/imports" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft size={16} /> Import history
      </Link>
      <PageHeader title="Import a statement" subtitle="Upload a CSV from your bank, check how it is read, then import." />
      <Stepper step={step} />

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      {step === 0 && (
        <div className={`${card} space-y-5 p-6`}>
          {active.length === 0 && accounts.isSuccess ? (
            <p className="text-sm text-slate-600">
              You need an account to import into.{' '}
              <Link to="/accounts" className="text-indigo-600 hover:underline">
                Create one first
              </Link>
              .
            </p>
          ) : (
            <>
              <Field label="Import into account">
                <select
                  className={input}
                  value={selectedAccount?.id ?? ''}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </Field>

              <div>
                <span className="text-sm font-medium text-slate-700">Statement file (.csv, up to 2 MB)</span>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="mt-1.5 flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-6 py-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40"
                >
                  <FileUp className="text-slate-400" size={28} />
                  {file ? (
                    <span className="text-sm font-medium text-slate-900">{file.name}</span>
                  ) : (
                    <span className="text-sm text-slate-500">Click to choose a CSV file</span>
                  )}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null)
                    setError(null)
                  }}
                />
              </div>

              <div className="flex justify-end">
                <button className={primaryButton} disabled={!file || !selectedAccount || read.isPending} onClick={() => read.mutate()}>
                  {read.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
                  {read.isPending ? 'Reading…' : 'Continue'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {step === 1 && mapping && first && (
        <>
          <div className={`${card} space-y-5 p-6`}>
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold text-slate-900">Tell us which column is which</h2>
              <span className="text-sm text-slate-500">
                {first.rowCount} row{first.rowCount === 1 ? '' : 's'} in {file?.name}
              </span>
            </div>
            {!first.suggestedMapping && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                We couldn’t work out the columns automatically. Please choose them below.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              {columnSelect('Date column', mapping.dateColumn, (v) => set({ dateColumn: v }))}
              <Field label="Date format">
                <select className={input} value={mapping.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as ColumnMapping['dateFormat'] })}>
                  {DATE_FORMATS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </Field>
              {columnSelect('Description column', mapping.descriptionColumn, (v) => set({ descriptionColumn: v }))}
            </div>

            <div className="space-y-3">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Amount layout">
                {(
                  [
                    ['single', 'One amount column'],
                    ['debit_credit', 'Separate debit and credit columns'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => set({ amountMode: mode })}
                    className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      mapping.amountMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mapping.amountMode === 'single' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {columnSelect('Amount column', mapping.amountColumn, (v) => set({ amountColumn: v }))}
                  <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                    <input type="checkbox" checked={!!mapping.invertSign} onChange={(e) => set({ invertSign: e.target.checked })} />
                    Positive numbers are money spent (typical for credit cards)
                  </label>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {columnSelect('Debit column (money out)', mapping.debitColumn, (v) => set({ debitColumn: v }))}
                  {columnSelect('Credit column (money in)', mapping.creditColumn, (v) => set({ creditColumn: v }))}
                </div>
              )}
            </div>
          </div>

          <div className={`${card} overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <h2 className="font-semibold text-slate-900">Preview</h2>
              {preview.isFetching && <Loader2 size={16} className="animate-spin text-slate-400" />}
              {parsed && !preview.isFetching && (
                <span className="text-sm text-slate-600">
                  <span className="font-medium text-emerald-600">{parsed.validCount} will be imported</span>
                  {parsed.errorCount > 0 && <span className="font-medium text-rose-600"> · {parsed.errorCount} will be skipped</span>}
                </span>
              )}
            </div>
            {!isComplete(mapping) && <p className="p-5 text-sm text-slate-500">Choose all the columns above to see a preview.</p>}
            {preview.isError && <p className="p-5 text-sm text-rose-700">{preview.error.message}</p>}
            {parsed && (
              <>
                {parsed.rows.length > 0 && (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Date</th>
                        <th className="px-3 py-2.5 font-medium">Description</th>
                        <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.rows.map((r) => (
                        <tr key={r.line}>
                          <td className="whitespace-nowrap px-5 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                          <td className="px-3 py-2.5 text-slate-900">{r.description}</td>
                          <td className={`whitespace-nowrap px-5 py-2.5 text-right font-semibold tabular-nums ${r.amount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {r.amount > 0 ? '+' : ''}
                            {formatMoney(r.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {parsed.errors.length > 0 && (
                  <ul className="border-t border-slate-100 bg-rose-50/40 px-5 py-3 text-sm text-rose-700">
                    {parsed.errors.map((e) => (
                      <li key={e.line}>
                        Line {e.line}: {e.message}
                      </li>
                    ))}
                    {parsed.errorCount > parsed.errors.length && <li>…and {parsed.errorCount - parsed.errors.length} more</li>}
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="flex justify-between">
            <button className={secondaryButton} onClick={() => setStep(0)}>
              Back
            </button>
            <button className={primaryButton} disabled={!canImport} onClick={() => start.mutate()}>
              {start.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
              {start.isPending ? 'Starting…' : `Import ${parsed?.validCount ?? ''} transactions`}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Rows already imported before are skipped automatically, and matching rules categorise new ones. You can roll back
            this import afterwards from the history page.
          </p>
        </>
      )}
    </div>
  )
}
