import type { ImportStatus } from '../api/imports'

const STYLES: Record<ImportStatus, { label: string; className: string }> = {
  pending: { label: 'Queued', className: 'bg-slate-100 text-slate-700' },
  processing: { label: 'Importing…', className: 'bg-indigo-50 text-indigo-700' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-700' },
  failed: { label: 'Failed', className: 'bg-rose-50 text-rose-700' },
  rolled_back: { label: 'Rolled back', className: 'bg-amber-50 text-amber-700' },
}

export default function StatusBadge({ status }: { status: ImportStatus }) {
  const { label, className } = STYLES[status]
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>{label}</span>
}
