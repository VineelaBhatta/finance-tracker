import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { Account } from '../api/accounts'
import type { Category } from '../api/categories'
import type { Transaction } from '../api/transactions'
import TransactionForm from './TransactionForm'

const account = (over: Partial<Account> = {}): Account => ({
  id: 'acc-1', name: 'Main', type: 'bank', currency: 'INR', openingBalance: 0, balance: 0, archivedAt: null, ...over,
})
const category = (id: string, name: string, type: Category['type']): Category => ({
  id, name, type, color: '#f97316', transactionCount: 0, ruleCount: 0, budgetCount: 0,
})
const food = category('cat-food', 'Food & Dining', 'expense')
const salary = category('cat-salary', 'Salary', 'income')

function setup(transaction?: Transaction, accounts = [account()], hasRules?: boolean) {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(
    <MemoryRouter>
      <TransactionForm accounts={accounts} expense={[food]} income={[salary]} hasRules={hasRules} transaction={transaction} onSubmit={onSubmit} onCancel={() => {}} />
    </MemoryRouter>,
  )
  return onSubmit
}
const fill = async (amount: string, description: string) => {
  await userEvent.type(screen.getByLabelText(/^Amount/), amount)
  await userEvent.type(screen.getByLabelText('Description'), description)
}

describe('TransactionForm', () => {
  it('saves an expense as a negative amount in minor units, leaving the category to the rules', async () => {
    const onSubmit = setup()
    await fill('1200.50', 'Groceries')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'acc-1', amount: -120050, description: 'Groceries', categoryId: undefined }),
    )
  })

  it('saves income as a positive amount', async () => {
    const onSubmit = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Income' }))
    await fill('80000', 'Salary')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: 8000000 }))
  })

  it('avoids floating point error: 19.99 is exactly 1999 minor units', async () => {
    const onSubmit = setup()
    await fill('19.99', 'Netflix')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: -1999 }))
  })

  it('sends the chosen category as a manual choice', async () => {
    const onSubmit = setup()
    await fill('50', 'Lunch')
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'cat-food')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'cat-food' }))
  })

  it.each(['', 'abc', '1.234', '0', '-5'])('rejects the amount %j without submitting', async (amount) => {
    const onSubmit = setup()
    if (amount) await userEvent.type(screen.getByLabelText(/^Amount/), amount)
    await userEvent.type(screen.getByLabelText('Description'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('uses the currency of the selected account for the amount rules', async () => {
    const onSubmit = setup(undefined, [account({ id: 'jp', name: 'Yen', currency: 'JPY' })])
    expect(screen.getByLabelText('Amount (JPY)')).toBeInTheDocument()
    await fill('500', 'Ramen')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: -500 })) // no decimals in yen
  })

  it('when editing a rule-categorised transaction, says so and does not turn it into a manual choice', async () => {
    const tx: Transaction = {
      id: 't1', accountId: 'acc-1', categoryId: 'cat-food', categorySource: 'rule',
      date: '2026-12-01', amount: -45000, description: 'Swiggy', notes: null,
    }
    const onSubmit = setup(tx)
    expect(screen.getByText(/Currently set by a rule: Food & Dining/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Category/)).toHaveValue('') // "Auto", not the rule's category
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ categoryId: null, amount: -45000 })) // null = keep using rules
  })

  it('shows the server error and stays editable', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Account is archived'))
    render(
      <MemoryRouter>
        <TransactionForm accounts={[account()]} expense={[food]} income={[]} onSubmit={onSubmit} onCancel={() => {}} />
      </MemoryRouter>,
    )
    await fill('10', 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Account is archived')
  })

  it('tells the user when they have no rules, so Auto is not a mystery', () => {
    setup(undefined, [account()], false)
    expect(screen.getByText(/You have no rules yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a rule' })).toHaveAttribute('href', '/categories')
  })

  it('shows the normal hint when rules exist or are still loading', () => {
    setup(undefined, [account()], true)
    expect(screen.getByText(/Auto uses your rules/)).toBeInTheDocument()
    expect(screen.queryByText(/You have no rules yet/)).not.toBeInTheDocument()
  })
})
