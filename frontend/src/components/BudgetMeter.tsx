import { CheckCircle2, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { Budget, BudgetStatus } from '../api/budgets'
import { chart } from '../lib/chartTokens'

// Fill carries severity: the accent hue, then the status warning and critical steps. The unfilled
// track is a light tint of the same colour so the state reads across the whole bar.
const STATUS: Record<BudgetStatus, { color: string; label: string; icon: typeof CheckCircle2; iconColor: string }> = {
  ok: { color: chart.income, label: 'On track', icon: CheckCircle2, iconColor: chart.deltaGood },
  warning: { color: '#fbb315', label: 'Close to the limit', icon: TriangleAlert, iconColor: '#c98a00' },
  over: { color: chart.deltaBad, label: 'Over budget', icon: OctagonAlert, iconColor: chart.deltaBad },
}

export function StatusLabel({ status }: { status: BudgetStatus }) {
  const { label, icon: Icon, iconColor } = STATUS[status]
  // Icon + words, so status never relies on colour alone. The text uses ink, not the status colour.
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
      <Icon size={14} style={{ color: iconColor }} aria-hidden />
      {label}
    </span>
  )
}

export default function BudgetMeter({ budget }: { budget: Budget }) {
  const { color } = STATUS[budget.status]
  const filled = Math.min(budget.percent, 100)
  return (
    <div
      role="meter"
      aria-label="Budget used"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={filled}
      aria-valuetext={`${budget.percent}% used`}
      className="relative h-2.5 rounded-full"
      style={{ backgroundColor: `${color}26` }}
    >
      <div className="h-full rounded-full transition-all" style={{ width: `${filled}%`, backgroundColor: color }} />
      {/* Where the alert triggers */}
      <span
        className="absolute -top-0.5 h-3.5 w-px"
        style={{ left: `${budget.alertThreshold}%`, backgroundColor: chart.inkSecondary }}
        title={`Alert at ${budget.alertThreshold}%`}
        aria-hidden
      />
    </div>
  )
}
