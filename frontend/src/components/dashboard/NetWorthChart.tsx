import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { NetWorthMonth } from '../../api/dashboard'
import { chart } from '../../lib/chartTokens'
import { formatCompact, formatMoney } from '../../lib/money'
import ChartTooltip from './ChartTooltip'
import { monthLong, monthShort } from './chartFormat'

/** One series: a 2px line with an 8px+ end marker. A line may use a non-zero baseline, so changes stay visible. */
export default function NetWorthChart({ data, currency }: { data: NetWorthMonth[]; currency: string }) {
  const rows = data.map((d) => ({ ...d, label: monthShort(d.month) }))
  const last = rows.length - 1
  return (
    <div style={{ height: 240 }} role="img" aria-label="Net worth at the end of each month. A table view is available.">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={chart.grid} strokeDasharray="" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: chart.axis }} tick={{ fill: chart.inkSecondary, fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            domain={['auto', 'auto']}
            tick={{ fill: chart.inkSecondary, fontSize: 12 }}
            tickFormatter={(v: number) => formatCompact(v, currency)}
          />
          <Tooltip
            cursor={{ stroke: chart.axis, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (NetWorthMonth & { label: string }) | undefined
              if (!active || !row) return null
              return (
                <ChartTooltip
                  title={`End of ${monthLong(row.month)}`}
                  rows={[{ label: 'Net worth', value: formatMoney(row.netWorth, currency), swatch: chart.netWorth }]}
                />
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="netWorth"
            stroke={chart.netWorth}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={({ cx, cy, index }) =>
              index === last ? (
                // End marker: r=5 (10px), with a 2px ring in the surface colour.
                <circle key="end" cx={cx} cy={cy} r={5} fill={chart.netWorth} stroke={chart.surface} strokeWidth={2} />
              ) : (
                <g key={index} />
              )
            }
            activeDot={{ r: 5, fill: chart.netWorth, stroke: chart.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
