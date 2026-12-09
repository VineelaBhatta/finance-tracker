import { expect, test } from '@playwright/test'
import { createAccount, register } from './helpers'

const FILE = 'fixtures/statement.csv'

async function importStatement(page: import('@playwright/test').Page) {
  await page.goto('/imports/new')
  await page.locator('input[type="file"]').setInputFiles(FILE)
  await page.getByRole('button', { name: 'Continue' }).click()
}

test('import a bank statement, skip duplicates on re-import, and roll back', async ({ page }) => {
  await register(page)
  await createAccount(page, 'Statement Bank')

  // Step 1 and 2: the columns are recognised and the preview shows exactly what will happen.
  await importStatement(page)
  await expect(page.getByText('8 will be imported')).toBeVisible()
  await expect(page.getByText('1 will be skipped')).toBeVisible()
  await expect(page.getByText(/Line 9: Invalid date/)).toBeVisible()
  await expect(page.getByText('UPI-SWIGGY-4821')).toBeVisible()

  // Step 3: the import runs in the background and finishes.
  await page.getByRole('button', { name: 'Import 8 transactions' }).click()
  await expect(page).toHaveURL(/\/imports$/)
  const rows = page.locator('tbody tr')
  await expect(rows.first()).toContainText('Completed')
  await expect(rows.first()).toContainText('8 / 9')

  // The two identical coffees are both kept (real repeat purchases)...
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await expect(page.getByRole('cell', { name: 'Coffee', exact: true })).toHaveCount(2)
  await expect(page.getByRole('cell', { name: '+₹80,000.00' })).toBeVisible()

  // ...and importing the same file again adds nothing.
  await importStatement(page)
  await page.getByRole('button', { name: 'Import 8 transactions' }).click()
  await expect(page).toHaveURL(/\/imports$/)
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Completed')
  await expect(rows.first()).toContainText('0 / 9') // nothing new imported
  await expect(rows.first()).toContainText('8') // duplicates

  // Rolling back the first import removes exactly its transactions.
  await rows.nth(1).getByRole('button', { name: /Roll back/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Roll back' }).click()
  await expect(page.getByText('Rolled back: 8 transactions removed.')).toBeVisible()
  await expect(rows.nth(1)).toContainText('Rolled back')
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await expect(page.getByRole('heading', { name: 'No transactions yet' })).toBeVisible()
})
