import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { card } from '../ui'
import { chart } from '../../lib/chartTokens'

interface Props {
  label: string
  value: string
  /** Percent change vs the previous period, or null when there is nothing to compare with. */
  change: number | null
  /** Whether an increase is good news (income, savings) or bad (spending). Decides the delta colour. */
  upIsGood: boolean
  /** Tooltip describing the comparison period. */
  comparison: string
  muted?: boolean
}

export default function StatTile({ label, value, change, upIsGood, comparison, muted }: Props) {
  const flat = change === 0
  const good = change !== null && !flat && (change > 0) === upIsGood
  const Icon = change === null || flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight

  return (
    <div className={`${card} p-5`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      {/* Proportional figures on a large standalone number (tabular-nums is for columns). */}
      <p className={`mt-2 text-3xl font-semibold tracking-tight ${muted ? 'text-slate-400' : 'text-slate-900'}`}>{value}</p>
      <p
        className="mt-2 flex items-center gap-1 text-sm"
        style={{ color: change === null || flat ? chart.inkSecondary : good ? chart.deltaGood : chart.deltaBad }}
        title={comparison}
      >
        <Icon size={16} aria-hidden />
        {change === null ? (
          <span>No earlier data to compare</span>
        ) : (
          <span>
            {change > 0 ? '+' : ''}
            {change}% <span className="text-slate-500">vs previous period</span>
          </span>
        )}
      </p>
    </div>
  )
}
