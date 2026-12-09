import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /Try the demo/ }).click()
  await expect(page.getByRole('heading', { name: 'Biggest expenses' })).toBeVisible()
})

test('the dashboard finds recurring payments from the history', async ({ page }) => {
  const card = page.getByRole('region', { name: 'Recurring payments' })
  await expect(card).toBeVisible()
  // Rent and subscriptions repeat on a steady schedule and amount, so they are found...
  await expect(card.getByText('NEFT RENT - PRIYA REALTY')).toBeVisible()
  await expect(card.getByText('NETFLIX.COM')).toBeVisible()
  await expect(card.getByText(/a month/)).toBeVisible()
  // ...but a food order with a different amount every time is not.
  await expect(card.getByText(/SWIGGY|ZOMATO/)).toHaveCount(0)
})

test('exports the transactions as a CSV file', async ({ page }) => {
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^transactions-\d{4}-\d{2}-\d{2}\.csv$/)

  const text = await readFile((await download.path())!, 'utf8')
  expect(text.charCodeAt(0)).toBe(0xfeff) // BOM so Excel reads UTF-8
  expect(text).toContain('Date,Account,Description,Category,Amount,Currency,Notes')
  expect(text).toContain('NEFT SALARY ACME TECHNOLOGIES')
  expect(text).toContain(',85000.00,INR,') // income is a plain number
  expect(text).toMatch(/,-\d+\.\d\d,INR,/) // spending stays a real negative number, not text
  expect(text).not.toMatch(/,'-\d/) // never the guarded-as-text form
})

test('exporting respects the active filter', async ({ page }) => {
  await page.getByRole('link', { name: 'Transactions' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible()
  await page.getByPlaceholder('Search description…').fill('netflix')
  await expect(page.getByRole('cell', { name: /NETFLIX/ }).first()).toBeVisible()

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()])
  const lines = (await readFile((await download.path())!, 'utf8')).slice(1).trim().split('\r\n')
  expect(lines.length).toBeGreaterThan(1)
  expect(lines.slice(1).every((l) => /netflix/i.test(l))).toBe(true) // only the matching rows
})
