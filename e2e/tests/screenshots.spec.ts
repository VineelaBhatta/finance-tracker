import { type Page, expect, test } from '@playwright/test'

// Only runs on request:  SCREENSHOTS=1 npm test -- screenshots     (writes the README images)
test.skip(!process.env.SCREENSHOTS, 'screenshots are generated on demand')
test.use({ viewport: { width: 1440, height: 900 } })

const OUT = '../docs/screenshots'
// The sidebar is as tall as the viewport, so size the viewport to the page: no full-page capture with a cut-off sidebar.
const shot = async (page: Page, name: string, height = 900) => {
  await page.setViewportSize({ width: 1440, height })
  await page.waitForLoadState('networkidle')
  // Capture the settled state: CSS transitions (e.g. the sidebar highlight fading) would otherwise be caught mid-fade.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
  await page.screenshot({ path: `${OUT}/${name}.png` })
}

test('capture README screenshots', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('button', { name: /Try the demo/ })).toBeVisible()
  await shot(page, '01-login')

  await page.getByRole('button', { name: /Try the demo/ }).click()
  await expect(page.getByRole('heading', { name: 'Spending by category' })).toBeVisible()
  await expect(page.locator('svg.recharts-surface').first()).toBeVisible()
  await shot(page, '02-dashboard', 1700)

  await page.getByRole('link', { name: 'Accounts' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Accounts' })).toBeVisible()
  await expect(page.getByText('HDFC Savings', { exact: true })).toBeVisible()
  await shot(page, '03-accounts', 640)

  await page.getByRole('link', { name: 'Transactions' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'NEFT SALARY ACME TECHNOLOGIES' }).first()).toBeVisible()
  await shot(page, '04-transactions', 1250)

  await page.getByRole('link', { name: 'Categories' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Categories & rules' })).toBeVisible()
  await expect(page.getByText('swiggy', { exact: true })).toBeVisible()
  await shot(page, '05-categories-rules', 1500)

  await page.getByRole('link', { name: 'Budgets' }).first().click()
  // The URL changes a moment before the new page renders, so wait for its heading first.
  await expect(page.getByRole('heading', { level: 1, name: 'Budgets' })).toBeVisible()
  await expect(page.getByRole('meter').first()).toBeVisible()
  await shot(page, '06-budgets', 1000)

  await page.goto('/imports/new')
  await page.locator('input[type="file"]').setInputFiles('fixtures/statement.csv')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('8 will be imported')).toBeVisible()
  await shot(page, '07-import-wizard', 1000)
})
