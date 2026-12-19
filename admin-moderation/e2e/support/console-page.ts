import { expect, type Locator, type Page } from '@playwright/test'
import { E2E_PASSWORD, type Account } from './accounts'

/** Signs in on the console's own `/sign-in` page (ARCHITECTURE.md §9.1). */
export async function signIn(page: Page, account: Account): Promise<void> {
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Password').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export function sidebar(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main' })
}

/** Unique per run, 8–500 characters, no line breaks (role reasons reject them). */
export function reasonFor(action: string): string {
  return `E2E ${action} ${Date.now()}`
}

export async function expectOnFindContent(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Find content' })).toBeVisible()
}
