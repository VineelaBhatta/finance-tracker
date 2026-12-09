import { expect, test } from '@playwright/test'
import { PASSWORD, addTransaction, createAccount, register, uniqueEmail } from './helpers'

test('sign up, track money, see it on the dashboard, sign out and back in', async ({ page }) => {
  const email = uniqueEmail()
  await register(page, email)

  // A new user starts with an empty dashboard that points to the first step.
  await expect(page.getByText('Your dashboard starts with an account')).toBeVisible()

  await createAccount(page, 'E2E Bank', '1000')
  await expect(page.getByText('₹1,000.00').first()).toBeVisible()

  await addTransaction(page, { kind: 'Income', amount: '5000', description: 'Salary' })
  await addTransaction(page, { kind: 'Expense', amount: '1200.50', description: 'Groceries' })

  // Money is exact: 1000 + 5000 - 1200.50
  await expect(page.getByRole('cell', { name: '+₹5,000.00' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '-₹1,200.50' })).toBeVisible()
  await page.getByRole('link', { name: 'Accounts' }).first().click()
  await expect(page.getByText('₹4,799.50').first()).toBeVisible()

  // The dashboard is computed from those transactions.
  await page.getByRole('link', { name: 'Dashboard' }).first().click()
  // The stat tile is the parent of its label paragraph (the chart legend also says "Income", but in a list item).
  const tile = (label: string) => page.locator('p', { hasText: new RegExp(`^${label}$`) }).first().locator('xpath=..')
  await expect(tile('Income')).toContainText('₹5,000.00')
  await expect(tile('Spent')).toContainText('₹1,200.50')
  await expect(tile('Saved')).toContainText('₹3,799.50')

  // The session survives a reload (the refresh cookie restores it)...
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

  // ...ends on sign out, and a protected page then bounces to the login screen...
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/accounts')
  await expect(page).toHaveURL(/\/login$/)

  // ...and signing in again brings the data back.
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Password/).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(tile('Saved')).toContainText('₹3,799.50')
})

test('wrong credentials show an error and do not sign in', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.getByLabel(/^Password/).fill('not-a-real-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid credentials')
  await expect(page).toHaveURL(/\/login$/)
})
