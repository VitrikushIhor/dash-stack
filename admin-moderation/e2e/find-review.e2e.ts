import { expect, test } from '@playwright/test'
import { STAFF } from './support/accounts'
import { expectOnFindContent, sidebar } from './support/console-page'
import { E2E_ENV } from './support/e2e-env'
import { readRunFixture } from './support/run-fixture'

test.use({ storageState: STAFF.moderator.storageState })

test.describe('Moderator finds and reviews content', () => {
  test('should open a published test from its main app link as a read-only review', async ({
    page,
  }) => {
    const { review } = readRunFixture().tests
    await page.goto('/')
    await expectOnFindContent(page)
    await expect(sidebar(page).getByRole('link')).toHaveText(['Find content'])

    await page
      .getByRole('textbox', { name: 'Test or topic link or ID' })
      .fill(`${E2E_ENV.mainAppUrl}/learning/tests/${review.id}`)
    await expect(page.getByText('Recognised:')).toBeVisible()
    await page.getByRole('button', { name: 'Open review' }).click()

    await expect(page).toHaveURL(`/tests/${review.id}`)
    await expect(page.getByRole('heading', { level: 1, name: review.title })).toBeVisible()
    await expect(page.getByText('Which word is a noun?')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Preview lineage block' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Permanently delete' })).toHaveCount(0)
  })
})
