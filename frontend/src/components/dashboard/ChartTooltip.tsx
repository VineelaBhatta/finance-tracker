import { chart } from '../../lib/chartTokens'

export interface TooltipRow {
  label: string
  value: string
  /** Colour of the key mark beside the text. The text itself always uses the ink tokens. */
  swatch?: string
}

export default function ChartTooltip({ title, rows }: { title: string; rows: TooltipRow[] }) {
  return (
    <div
      className="rounded-lg border bg-white px-3 py-2 text-xs shadow-lg"
      style={{ borderColor: chart.grid, color: chart.ink }}
    >
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-6" style={{ color: chart.inkSecondary }}>
          <span className="flex items-center gap-1.5">
            {r.swatch && <span className="size-2 rounded-sm" style={{ backgroundColor: r.swatch }} />}
            {r.label}
          </span>
          <span className="font-medium tabular-nums" style={{ color: chart.ink }}>
            {r.value}
          </span>
        </p>
      ))}
    </div>
  )
}
