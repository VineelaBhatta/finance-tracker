import { chart } from '../../lib/chartTokens'
import { formatMoney } from '../../lib/money'

export interface RankedRow {
  key: string
  name: string
  total: number
  count: number
  /** Not a real category (Uncategorised / Other): drawn in neutral grey, not the series hue. */
  neutral?: boolean
}

/**
 * Ranked horizontal bars: one hue, largest first, one baseline. Each row is name | bar | amount, so the
 * amounts are always readable beside their bars (the tooltip adds the share).
 */
export default function RankedBars({ rows, currency, total }: { rows: RankedRow[]; currency: string; total: number }) {
  const max = Math.max(...rows.map((r) => r.total), 1)
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const share = total > 0 ? Math.round((r.total / total) * 100) : 0
        return (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_1fr_auto]"
            title={`${r.name}: ${formatMoney(r.total, currency)} · ${share}% · ${r.count} transaction${r.count === 1 ? '' : 's'}`}
          >
            <span className="truncate text-slate-700">{r.name}</span>
            <span className="block h-2.5 rounded-r-[4px]" style={{ background: 'transparent' }}>
              <span
                className="block h-full rounded-r-[4px]"
                style={{ width: `${Math.max((r.total / max) * 100, 2)}%`, backgroundColor: r.neutral ? chart.neutralBar : chart.income }}
              />
            </span>
            <span className="min-w-20 text-right font-medium tabular-nums text-slate-900">{formatMoney(r.total, currency)}</span>
          </li>
        )
      })}
    </ul>
  )
}
