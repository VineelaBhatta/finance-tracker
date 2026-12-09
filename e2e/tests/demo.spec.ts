import { expect, test } from '@playwright/test'
import { register } from './helpers'

test('"Try the demo" opens a fully populated app without signing up', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /Try the demo/ }).click()
  await expect(page).toHaveURL(/\/dashboard$/)

  // The dashboard has real numbers and charts, not an empty state.
  await expect(page.getByRole('heading', { name: 'Spending by category' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Biggest expenses' })).toBeVisible()
  await expect(page.getByText('Food & Dining').first()).toBeVisible()
  await expect(page.getByText('Your dashboard starts with an account')).toHaveCount(0)

  // Accounts, transactions, rules and budgets are all filled in.
  await page.getByRole('link', { name: 'Accounts' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Accounts' })).toBeVisible()
  await expect(page.getByText('HDFC Savings', { exact: true })).toBeVisible()
  await expect(page.getByText('Cash Wallet', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'NEFT SALARY ACME TECHNOLOGIES' }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Budgets' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Budgets' })).toBeVisible()
  await expect(page.getByRole('meter').first()).toBeVisible()
  await page.getByRole('link', { name: 'Categories' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Categories & rules' })).toBeVisible()
  await expect(page.getByText('swiggy', { exact: true })).toBeVisible()
})

test('an empty account can load sample data in one click', async ({ page }) => {
  await register(page)
  await expect(page.getByText('Your dashboard starts with an account')).toBeVisible()
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect(page.getByRole('heading', { name: 'Spending by category' })).toBeVisible()
  await expect(page.getByText('Your dashboard starts with an account')).toHaveCount(0)

  // Sample data is for empty accounts only, so the empty-state button is gone for good.
  await page.getByRole('link', { name: 'Dashboard' }).first().click()
  await expect(page.getByRole('button', { name: 'Load sample data' })).toHaveCount(0)
})
