import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TrendMonth } from '../../api/dashboard'
import { chart } from '../../lib/chartTokens'
import { formatCompact, formatMoney } from '../../lib/money'
import ChartTooltip from './ChartTooltip'
import { monthLong, monthShort } from './chartFormat'

export function TrendLegend() {
  return (
    <ul className="flex gap-4 text-xs" style={{ color: chart.inkSecondary }}>
      {[
        ['Income', chart.income],
        ['Expense', chart.expense],
      ].map(([name, color]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />
          {name}
        </li>
      ))}
    </ul>
  )
}

/**
 * Income vs expense per month: two series on one axis, thin rounded-top bars with a 2px gap between them.
 * Animation is off: it is decorative, respects reduced-motion users, and keeps screenshots deterministic.
 */
export default function MonthlyTrendChart({ data, currency }: { data: TrendMonth[]; currency: string }) {
  const rows = data.map((d) => ({ ...d, label: monthShort(d.month) }))
  return (
    <div style={{ height: 260 }} role="img" aria-label="Income and expense for each of the last months. A table view is available.">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={chart.grid} strokeDasharray="" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: chart.axis }} tick={{ fill: chart.inkSecondary, fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: chart.inkSecondary, fontSize: 12 }}
            tickFormatter={(v: number) => formatCompact(v, currency)}
          />
          <Tooltip
            cursor={{ fill: 'rgba(25,25,25,0.04)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (TrendMonth & { label: string }) | undefined
              if (!active || !row) return null
              return (
                <ChartTooltip
                  title={monthLong(row.month)}
                  rows={[
                    { label: 'Income', value: formatMoney(row.income, currency), swatch: chart.income },
                    { label: 'Expense', value: formatMoney(row.expense, currency), swatch: chart.expense },
                    { label: 'Net', value: formatMoney(row.net, currency) },
                  ]}
                />
              )
            }}
          />
          <Bar dataKey="income" name="Income" fill={chart.income} barSize={12} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="expense" name="Expense" fill={chart.expense} barSize={12} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
