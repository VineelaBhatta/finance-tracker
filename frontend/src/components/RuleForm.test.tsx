import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Category } from '../api/categories'
import RuleForm from './RuleForm'

const cat = (id: string, name: string, type: Category['type']): Category => ({
  id, name, type, color: '#000000', transactionCount: 0, ruleCount: 0, budgetCount: 0,
})

function setup() {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(
    <RuleForm expense={[cat('food', 'Food & Dining', 'expense')]} income={[cat('sal', 'Salary', 'income')]} onSubmit={onSubmit} onCancel={() => {}} />,
  )
  return onSubmit
}

describe('RuleForm', () => {
  it('creates a "contains" rule with the default priority', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText(/^Text/), 'swiggy')
    await userEvent.click(screen.getByRole('button', { name: 'Create rule' }))
    expect(onSubmit).toHaveBeenCalledWith({ matchType: 'contains', pattern: 'swiggy', categoryId: 'food', priority: 100 })
  })

  it('supports "starts with" and an income category', async () => {
    const onSubmit = setup()
    await userEvent.selectOptions(screen.getByLabelText('When the description'), 'starts with')
    await userEvent.type(screen.getByLabelText(/^Text/), 'neft salary')
    await userEvent.selectOptions(screen.getByLabelText('Put it in category'), 'Salary')
    await userEvent.click(screen.getByRole('button', { name: 'Create rule' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ matchType: 'starts_with', categoryId: 'sal' }))
  })

  it.each(['0', '10001', '1.5', 'abc'])('rejects priority %j', async (priority) => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText(/^Text/), 'x')
    const field = screen.getByLabelText(/^Priority/)
    await userEvent.clear(field)
    await userEvent.type(field, priority)
    await userEvent.click(screen.getByRole('button', { name: 'Create rule' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/Priority/)
  })
})
