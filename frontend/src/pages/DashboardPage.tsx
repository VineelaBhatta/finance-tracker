import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, Repeat, Sparkles, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listAccounts } from '../api/accounts'
import { loadDemoData } from '../api/demo'
import {
  getCurrencies,
  getMonthlyTrend,
  getNetWorth,
  getRecurring,
  getSpendingByCategory,
  getSummary,
  getTopSpending,
} from '../api/dashboard'
import { listTransactions } from '../api/transactions'
import ChartCard from '../components/dashboard/ChartCard'
import DataTable from '../components/dashboard/DataTable'
import MonthlyTrendChart, { TrendLegend } from '../components/dashboard/MonthlyTrendChart'
import NetWorthChart from '../components/dashboard/NetWorthChart'
import RankedBars, { type RankedRow } from '../components/dashboard/RankedBars'
import StatTile from '../components/dashboard/StatTile'
import { monthLong } from '../components/dashboard/chartFormat'
import EmptyState from '../components/EmptyState'
import PageHeader from '../components/PageHeader'
import { card, input, primaryButton, secondaryButton } from '../components/ui'
import { formatDate } from '../lib/date'
import { formatMoney, formatWhole } from '../lib/money'
import { useBudgetAlerts } from '../hooks/useBudgetAlerts'
import { PERIODS, type PeriodKey, percentChange, resolvePeriod } from '../lib/period'

const MAX_BARS = 7
const keep = { placeholderData: keepPreviousData } // hold the previous render while refetching: no skeleton flash

export default function DashboardPage() {
  const qc = useQueryClient()
  const [periodKey, setPeriodKey] = useState<PeriodKey>('this-month')
  const [currencyChoice, setCurrencyChoice] = useState('')
  const { from, to } = useMemo(() => resolvePeriod(periodKey), [periodKey])
  const currency = currencyChoice || undefined
  const params = { from, to, currency }

  const currencies = useQuery({ queryKey: ['dashboard', 'currencies'], queryFn: getCurrencies })
  const summary = useQuery({ queryKey: ['dashboard', 'summary', params], queryFn: () => getSummary(params), ...keep })
  const spending = useQuery({ queryKey: ['dashboard', 'spending', params], queryFn: () => getSpendingByCategory(params), ...keep })
  const top = useQuery({ queryKey: ['dashboard', 'top', params], queryFn: () => getTopSpending(params), ...keep })
  const trend = useQuery({ queryKey: ['dashboard', 'trend', currency], queryFn: () => getMonthlyTrend(currency), ...keep })
  const worth = useQuery({ queryKey: ['dashboard', 'worth', currency], queryFn: () => getNetWorth(currency), ...keep })
  const recurring = useQuery({ queryKey: ['dashboard', 'recurring', currency], queryFn: () => getRecurring(currency), ...keep })
  const recent = useQuery({
    queryKey: ['transactions', 'recent'],
    queryFn: () => listTransactions({ page: 1, pageSize: 5 }),
    ...keep,
  })
  const accounts = useQuery({ queryKey: ['accounts', true], queryFn: () => listAccounts(true) })
  const { alerts } = useBudgetAlerts()
  // Fills a brand-new account with sample data so the whole app can be explored. Refreshes everything afterwards.
  const sample = useMutation({ mutationFn: loadDemoData, onSuccess: () => qc.invalidateQueries() })
  const accountById = new Map((accounts.data ?? []).map((a) => [a.id, a]))

  const cur = summary.data?.currency ?? currency ?? 'INR'
  const s = summary.data
  const comparison = s ? `Compared with ${formatDate(s.previous.from)} to ${formatDate(s.previous.to)}` : ''
  const stale = summary.isPlaceholderData || spending.isPlaceholderData

  // Fold the long tail of categories into one "Other" bar so the chart stays readable.
  const categoryRows: RankedRow[] = useMemo(() => {
    const items = spending.data?.items ?? []
    const rows = items.slice(0, MAX_BARS).map((i) => ({
      key: i.categoryId ?? 'none',
      name: i.name,
      total: i.total,
      count: i.count,
      neutral: i.categoryId === null,
    }))
    const rest = items.slice(MAX_BARS)
    if (rest.length > 0) {
      rows.push({
        key: 'other',
        name: `Other (${rest.length} categories)`,
        total: rest.reduce((sum, r) => sum + r.total, 0),
        count: rest.reduce((sum, r) => sum + r.count, 0),
        neutral: true,
      })
    }
    return rows
  }, [spending.data])

  if (currencies.isSuccess && currencies.data.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" />
        <div className={card}>
          <EmptyState
            icon={LayoutDashboard}
            title="Your dashboard starts with an account"
            text="Add an account and some transactions, or import a bank statement, and your spending will show up here."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/accounts" className={primaryButton}>
                  Add an account
                </Link>
                <button className={secondaryButton} disabled={sample.isPending} onClick={() => sample.mutate()}>
                  <Sparkles size={16} /> {sample.isPending ? 'Loading…' : 'Load sample data'}
                </button>
              </div>
            }
          />
          {sample.isError && <p role="alert" className="px-6 pb-6 text-center text-sm text-rose-700">{sample.error.message}</p>}
        </div>
      </div>
    )
  }

  const trendMonths = trend.data?.months ?? []
  const worthMonths = worth.data?.months ?? []
  const trendEmpty = trendMonths.every((m) => m.income === 0 && m.expense === 0)

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle="Where your money came from and where it went." />

      {alerts.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
          <div className="flex-1 text-slate-800">
            <p className="font-medium">
              {alerts.length} budget{alerts.length === 1 ? ' needs' : 's need'} your attention this month
            </p>
            <ul className="mt-1 space-y-0.5 text-slate-600">
              {alerts.slice(0, 3).map((b) => (
                <li key={b.id}>
                  {b.categoryName ?? 'All spending'}: {b.percent}% used
                  {b.status === 'over' ? ` (${formatMoney(-b.remaining, b.currency)} over)` : ''}
                </li>
              ))}
              {alerts.length > 3 && <li>and {alerts.length - 3} more</li>}
            </ul>
          </div>
          <Link to="/budgets" className="shrink-0 font-medium text-indigo-600 hover:underline">
            View budgets
          </Link>
        </div>
      )}

      {/* One filter row above everything it scopes */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriodKey(p.key)}
              aria-pressed={periodKey === p.key}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                periodKey === p.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {(currencies.data?.length ?? 0) > 1 && (
          <select
            className={`${input} w-auto`}
            aria-label="Currency"
            value={currencyChoice || cur}
            onChange={(e) => setCurrencyChoice(e.target.value)}
          >
            {currencies.data!.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        <span className="text-sm text-slate-500">
          {formatDate(from)} – {formatDate(to)}
        </span>
      </div>

      {summary.isError && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load the dashboard.</p>}

      {/* KPI row */}
      <div className={`grid gap-4 sm:grid-cols-3 transition-opacity ${stale ? 'opacity-60' : ''}`}>
        <StatTile
          label="Income"
          value={s ? formatMoney(s.income, cur) : '—'}
          change={s ? percentChange(s.income, s.previous.income) : null}
          upIsGood
          comparison={comparison}
          muted={!s}
        />
        <StatTile
          label="Spent"
          value={s ? formatMoney(s.expense, cur) : '—'}
          change={s ? percentChange(s.expense, s.previous.expense) : null}
          upIsGood={false}
          comparison={comparison}
          muted={!s}
        />
        <StatTile
          label="Saved"
          value={s ? formatMoney(s.net, cur) : '—'}
          change={s ? percentChange(s.net, s.previous.net) : null}
          upIsGood
          comparison={comparison}
          muted={!s}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Spending by category: ranked bars, since there can be many categories and the reader compares them */}
        <section className={`${card} p-5 transition-opacity ${spending.isPlaceholderData ? 'opacity-60' : ''}`} aria-label="Spending by category">
          <h2 className="text-base font-semibold text-slate-900">Spending by category</h2>
          <p className="mt-0.5 text-sm text-slate-500">Hover a bar for its share of total spending.</p>
          <div className="mt-4">
            {spending.isPending ? (
              <div className="h-40 animate-pulse rounded bg-slate-100" />
            ) : categoryRows.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No spending in this period.</p>
            ) : (
              <RankedBars rows={categoryRows} currency={cur} total={spending.data?.totalExpense ?? 0} />
            )}
          </div>
        </section>

        <section className={`${card} p-5 transition-opacity ${top.isPlaceholderData ? 'opacity-60' : ''}`} aria-label="Biggest expenses">
          <h2 className="text-base font-semibold text-slate-900">Biggest expenses</h2>
          <p className="mt-0.5 text-sm text-slate-500">Grouped by description.</p>
          <div className="mt-4">
            {top.isPending ? (
              <div className="h-40 animate-pulse rounded bg-slate-100" />
            ) : (top.data?.items.length ?? 0) === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">No spending in this period.</p>
            ) : (
              <RankedBars
                rows={top.data!.items.map((i) => ({ key: i.name, name: i.name, total: i.total, count: i.count }))}
                currency={cur}
                total={s?.expense ?? 0}
              />
            )}
          </div>
        </section>

        <ChartCard
          title="Income vs expense"
          subtitle="Last 12 months"
          header={<TrendLegend />}
          stale={trend.isPlaceholderData}
          chart={
            trend.isPending ? (
              <div className="h-64 animate-pulse rounded bg-slate-100" />
            ) : trendEmpty ? (
              <p className="py-16 text-center text-sm text-slate-500">No transactions in the last 12 months.</p>
            ) : (
              <MonthlyTrendChart data={trendMonths} currency={cur} />
            )
          }
          table={
            <DataTable
              columns={['Month', 'Income', 'Expense', 'Net']}
              rows={trendMonths.map((m) => [monthLong(m.month), formatMoney(m.income, cur), formatMoney(m.expense, cur), formatMoney(m.net, cur)])}
            />
          }
        />

        <ChartCard
          title="Net worth"
          subtitle="Total balance at the end of each month"
          header={
            worthMonths.length > 0 && (
              <p className="text-sm text-slate-500">
                Now <span className="font-semibold text-slate-900">{formatMoney(worthMonths[worthMonths.length - 1].netWorth, cur)}</span>
              </p>
            )
          }
          stale={worth.isPlaceholderData}
          chart={worth.isPending ? <div className="h-60 animate-pulse rounded bg-slate-100" /> : <NetWorthChart data={worthMonths} currency={cur} />}
          table={
            <DataTable
              columns={['Month end', 'Net worth']}
              rows={worthMonths.map((m) => [monthLong(m.month), formatMoney(m.netWorth, cur)])}
            />
          }
        />
      </div>

      {/* Recurring payments: found automatically from steady schedules and amounts */}
      <section className={`${card} p-5`} aria-label="Recurring payments">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Repeat size={16} className="text-slate-400" aria-hidden /> Recurring payments
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Subscriptions and bills that repeat on a steady schedule, found from your history.</p>
          </div>
          {(recurring.data?.items.length ?? 0) > 0 && (
            <p className="text-sm text-slate-500">
              About <span className="font-semibold text-slate-900">{formatWhole(recurring.data!.monthlyTotal, cur)}</span> a month
            </p>
          )}
        </div>
        {recurring.isPending ? (
          <div className="mt-4 h-24 animate-pulse rounded bg-slate-100" />
        ) : (recurring.data?.items.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">Nothing yet. Recurring payments appear once a payment has repeated at least three times.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {recurring.data!.items.map((r) => (
              <li key={r.name} className="flex items-center gap-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{r.name}</span>
                <span className="hidden rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 sm:inline">{r.frequency}</span>
                <span className="hidden text-slate-500 md:inline">next about {formatDate(r.nextExpected)}</span>
                <span className="w-28 text-right font-semibold tabular-nums text-slate-900">{formatMoney(r.averageAmount, cur)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recent transactions */}
      <section className={`${card} overflow-hidden`} aria-label="Recent transactions">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recent transactions</h2>
          <Link to="/transactions" className="text-sm font-medium text-indigo-600 hover:underline">
            View all
          </Link>
        </div>
        {recent.data?.items.length === 0 ? (
          <p className="border-t border-slate-100 px-5 py-8 text-center text-sm text-slate-500">No transactions yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {recent.data?.items.map((t) => {
              const account = accountById.get(t.accountId)
              return (
                <li key={t.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                  <span className="w-24 shrink-0 text-slate-500">{formatDate(t.date)}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{t.description}</span>
                  <span className="hidden text-slate-500 sm:inline">{account?.name}</span>
                  <span className={`w-32 shrink-0 text-right font-semibold tabular-nums ${t.amount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {t.amount > 0 ? '+' : ''}
                    {formatMoney(t.amount, account?.currency ?? cur)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
