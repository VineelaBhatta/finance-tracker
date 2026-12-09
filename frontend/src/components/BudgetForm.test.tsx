import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Budget } from '../api/budgets'
import type { Category } from '../api/categories'
import BudgetForm from './BudgetForm'

const cat = (id: string, name: string): Category => ({
  id, name, type: 'expense', color: '#000000', transactionCount: 0, ruleCount: 0, budgetCount: 0,
})

function setup(props: { budget?: Budget; overallAvailable?: boolean; categories?: Category[] } = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(
    <BudgetForm
      budget={props.budget}
      categories={props.categories ?? [cat('food', 'Food & Dining')]}
      overallAvailable={props.overallAvailable ?? true}
      defaultCurrency="INR"
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  )
  return onSubmit
}

describe('BudgetForm', () => {
  it('creates a category budget with the default 80% alert', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText(/^Monthly limit/), '15000')
    await userEvent.click(screen.getByRole('button', { name: 'Create budget' }))
    expect(onSubmit).toHaveBeenCalledWith({ categoryId: 'food', currency: 'INR', amount: 1500000, alertThreshold: 80 })
  })

  it('creates an overall budget with a null category', async () => {
    const onSubmit = setup()
    await userEvent.selectOptions(screen.getByLabelText(/^Applies to/), 'overall')
    await userEvent.type(screen.getByLabelText(/^Monthly limit/), '60000')
    await userEvent.click(screen.getByRole('button', { name: 'Create budget' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ categoryId: null, amount: 6000000 }))
  })

  it('hides the overall option when one already exists', () => {
    setup({ overallAvailable: false })
    expect(screen.queryByRole('option', { name: /overall/i })).not.toBeInTheDocument()
  })

  it.each(['0', '101', '2.5', 'x'])('rejects an alert level of %j', async (level) => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText(/^Monthly limit/), '100')
    const field = screen.getByLabelText(/^Alert me at/)
    await userEvent.clear(field)
    await userEvent.type(field, level)
    await userEvent.click(screen.getByRole('button', { name: 'Create budget' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a zero or invalid limit', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText(/^Monthly limit/), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Create budget' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('editing sends only the limit and alert level (what a budget covers is fixed)', async () => {
    const existing: Budget = {
      id: 'b', categoryId: 'food', categoryName: 'Food & Dining', categoryColor: '#000', currency: 'INR', amount: 100000,
      alertThreshold: 90, month: '2026-12', spent: 0, remaining: 100000, percent: 0, status: 'ok', projected: null, onPaceToExceed: false,
    }
    const onSubmit = setup({ budget: existing })
    expect(screen.getByLabelText(/^Applies to/)).toBeDisabled()
    const limit = screen.getByLabelText(/^Monthly limit/)
    await userEvent.clear(limit)
    await userEvent.type(limit, '2000')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onSubmit).toHaveBeenCalledWith({ amount: 200000, alertThreshold: 90 })
  })
})
