import { type Page, expect } from '@playwright/test'

export const PASSWORD = 'correct-horse-battery'

export const uniqueEmail = () => `pw-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`

/** Registers a brand-new user through the real UI and waits for the dashboard. */
export async function register(page: Page, email = uniqueEmail()) {
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/^Password/).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  return email
}

export async function createAccount(page: Page, name: string, opening = '0') {
  await page.getByRole('link', { name: 'Accounts' }).first().click()
  await page.getByRole('button', { name: /Add account/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Account name').fill(name)
  await dialog.getByLabel('Opening balance').fill(opening)
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText(name, { exact: true })).toBeVisible()
}

export async function addTransaction(
  page: Page,
  t: { kind: 'Expense' | 'Income'; amount: string; description: string },
) {
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await page.getByRole('button', { name: /Add transaction/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: t.kind, exact: true }).click()
  await dialog.getByLabel(/^Amount/).fill(t.amount)
  await dialog.getByLabel('Description').fill(t.description)
  await dialog.getByRole('button', { name: 'Add transaction' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('cell', { name: t.description, exact: true })).toBeVisible()
}
