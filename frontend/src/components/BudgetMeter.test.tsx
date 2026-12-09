import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Budget } from '../api/budgets'
import BudgetMeter, { StatusLabel } from './BudgetMeter'

const budget = (over: Partial<Budget>): Budget => ({
  id: 'b', categoryId: 'c', categoryName: 'Food', categoryColor: '#f97316', currency: 'INR', amount: 100_000,
  alertThreshold: 80, month: '2026-12', spent: 0, remaining: 100_000, percent: 0, status: 'ok',
  projected: null, onPaceToExceed: false, ...over,
})

describe('BudgetMeter', () => {
  it('exposes the percentage used to assistive technology', () => {
    render(<BudgetMeter budget={budget({ spent: 40_000, percent: 40 })} />)
    const meter = screen.getByRole('meter', { name: 'Budget used' })
    expect(meter).toHaveAttribute('aria-valuenow', '40')
    expect(meter).toHaveAttribute('aria-valuetext', '40% used')
  })

  it('caps the bar at 100% but still reports the real overspend', () => {
    render(<BudgetMeter budget={budget({ spent: 133_000, percent: 133, status: 'over' })} />)
    const meter = screen.getByRole('meter')
    expect(meter).toHaveAttribute('aria-valuenow', '100')
    expect(meter).toHaveAttribute('aria-valuetext', '133% used')
  })
})

describe('StatusLabel', () => {
  it.each([
    ['ok', 'On track'],
    ['warning', 'Close to the limit'],
    ['over', 'Over budget'],
  ] as const)('labels %s in words, never by colour alone', (status, label) => {
    render(<StatusLabel status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
