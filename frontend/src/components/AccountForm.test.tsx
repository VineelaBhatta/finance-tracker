import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Account } from '../api/accounts'
import AccountForm from './AccountForm'

const setup = (account?: Account) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(<AccountForm account={account} onSubmit={onSubmit} onCancel={() => {}} />)
  return onSubmit
}

describe('AccountForm', () => {
  it('creates a bank account in INR by default, converting the opening balance to paise', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText('Account name'), 'HDFC Savings')
    const opening = screen.getByLabelText(/^Opening balance/)
    await userEvent.clear(opening)
    await userEvent.type(opening, '50000.50')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(onSubmit).toHaveBeenCalledWith({ name: 'HDFC Savings', type: 'bank', currency: 'INR', openingBalance: 5000050 })
  })

  it('lets a credit card start with money owed (negative balance)', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText('Account name'), 'ICICI Card')
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'credit_card')
    const opening = screen.getByLabelText(/^Opening balance/)
    await userEvent.clear(opening)
    await userEvent.type(opening, '2500')
    await userEvent.click(screen.getByLabelText(/I owe/))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: 'credit_card', openingBalance: -250000 }))
  })

  it('rejects an invalid opening balance', async () => {
    const onSubmit = setup()
    await userEvent.type(screen.getByLabelText('Account name'), 'X')
    const opening = screen.getByLabelText(/^Opening balance/)
    await userEvent.clear(opening)
    await userEvent.type(opening, 'lots')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('does not allow changing the currency of an existing account', async () => {
    const existing: Account = { id: 'a', name: 'Main', type: 'bank', currency: 'USD', openingBalance: 12345, balance: 0, archivedAt: null }
    const onSubmit = setup(existing)
    expect(screen.getByLabelText(/^Currency/)).toBeDisabled()
    expect(screen.getByLabelText(/^Opening balance/)).toHaveValue('123.45')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    // Currency is omitted from the update payload entirely.
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Main', type: 'bank', openingBalance: 12345 })
  })
})
