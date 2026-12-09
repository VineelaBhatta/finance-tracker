import { type ReactNode, useState } from 'react'
import { card } from '../ui'

interface Props {
  title: string
  subtitle?: string
  /** Legend and any headline figure, shown above the plot. */
  header?: ReactNode
  chart: ReactNode
  /** Accessible table version of the same data. */
  table: ReactNode
  /** Dims the card while new data loads, instead of flashing a skeleton. */
  stale?: boolean
}

export default function ChartCard({ title, subtitle, header, chart, table, stale }: Props) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const tab = (v: 'chart' | 'table', label: string) => (
    <button
      type="button"
      onClick={() => setView(v)}
      aria-pressed={view === v}
      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
        view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-slate-200'
      }`}
    >
      {label}
    </button>
  )
  return (
    <section className={`${card} p-5 transition-opacity ${stale ? 'opacity-60' : ''}`} aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label={`${title} view`}>
          {tab('chart', 'Chart')}
          {tab('table', 'Table')}
        </div>
      </div>
      {view === 'chart' && header && <div className="mt-3">{header}</div>}
      <div className="mt-4">{view === 'chart' ? chart : table}</div>
    </section>
  )
}
