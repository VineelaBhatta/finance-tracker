import { expect, test } from '@playwright/test'
import { addTransaction, createAccount, register } from './helpers'

test('rules categorise automatically, and a budget raises an alert', async ({ page }) => {
  await register(page)
  await createAccount(page, 'Rules Bank')

  // Without rules, "Auto" has nothing to apply and the form says so.
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await page.getByRole('button', { name: /Add transaction/ }).first().click()
  await expect(page.getByRole('dialog').getByText(/You have no rules yet/)).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  // Create a rule: description contains "swiggy" -> Food & Dining.
  await page.getByRole('link', { name: 'Categories' }).first().click()
  await page.getByRole('button', { name: 'Add rule' }).first().click()
  const ruleDialog = page.getByRole('dialog')
  await ruleDialog.getByLabel(/^Text/).fill('swiggy')
  await ruleDialog.getByLabel('Put it in category').selectOption({ label: 'Food & Dining' })
  await ruleDialog.getByRole('button', { name: 'Create rule' }).click()
  await expect(page.getByText('swiggy', { exact: true })).toBeVisible()

  // A new transaction with Auto picks the category by itself (case-insensitive match).
  await addTransaction(page, { kind: 'Expense', amount: '450', description: 'SWIGGY dinner' })
  const row = page.getByRole('row', { name: /SWIGGY dinner/ })
  await expect(row).toContainText('Food & Dining')

  // A 500 budget on Food & Dining is 90% used, which is past the 80% alert level.
  await page.getByRole('link', { name: 'Budgets' }).first().click()
  await page.getByRole('button', { name: /Add budget/ }).first().click()
  const budgetDialog = page.getByRole('dialog')
  await budgetDialog.getByLabel(/^Applies to/).selectOption({ label: 'Food & Dining' })
  await budgetDialog.getByLabel(/^Monthly limit/).fill('500')
  await budgetDialog.getByRole('button', { name: 'Create budget' }).click()
  await expect(page.getByText('Close to the limit')).toBeVisible()
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuetext', '90% used')

  // The alert shows in the sidebar and on the dashboard.
  await expect(page.getByLabel('1 budget alert').first()).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard' }).first().click()
  await expect(page.getByText('1 budget needs your attention this month')).toBeVisible()

  // Going over the limit changes the status.
  await addTransaction(page, { kind: 'Expense', amount: '100', description: 'Swiggy lunch' })
  await page.getByRole('link', { name: 'Budgets' }).first().click()
  await expect(page.getByText('Over budget')).toBeVisible()
  await expect(page.getByText('₹50.00 over the limit')).toBeVisible()
})
