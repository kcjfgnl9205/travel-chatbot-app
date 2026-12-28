import { expect, test } from '@playwright/test'

test('home page renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Admin Boilerplate' })).toBeVisible()
})

test('counter increments on click', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Increment' }).click()
  await expect(page.getByText('count:')).toContainText('1')
})

test('navigates to the about page from the header', async ({ page }) => {
  await page.goto('/')
  // The footer links to About too, so scope to the header (<header> = banner role).
  await page.getByRole('banner').getByRole('link', { name: 'About' }).click()
  await expect(page.getByRole('heading', { name: 'About' })).toBeVisible()
})

test('renders the site footer on every page', async ({ page }) => {
  await page.goto('/')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toBeVisible()
  await expect(footer.getByRole('link', { name: 'About' })).toBeVisible()
})
