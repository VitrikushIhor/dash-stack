import { expect, test } from '@playwright/test'
import { NO_ROLE, PLATFORM_ROLES, STAFF } from './support/accounts'
import { expectOnFindContent, reasonFor, sidebar, signIn } from './support/console-page'
import { readRunFixture } from './support/run-fixture'
import { StaffApi } from './support/staff-api'

test.describe('Console access by role', () => {
  test('should send an account without a platform role to Access denied', async ({ page }) => {
    await signIn(page, NO_ROLE)

    await expect(page).toHaveURL('/denied')
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
    await expect(sidebar(page)).toHaveCount(0)
  })

  test.describe('as a moderator', () => {
    test.use({ storageState: STAFF.moderator.storageState })

    test('should redirect administrator routes to Find content', async ({ page }) => {
      for (const path of ['/audit', '/roles', '/deletion', '/cases/resolve']) {
        await page.goto(path)
        await expectOnFindContent(page)
      }
      await expect(sidebar(page).getByRole('link', { name: 'Audit log' })).toHaveCount(0)
    })
  })

  test.describe('as a senior moderator who loses the role', () => {
    test.use({ storageState: STAFF.downgrade.storageState })

    test('should close the page and show the access-changed banner on the next action', async ({
      page,
    }) => {
      const userId = readRunFixture().userIds.downgrade
      const admin = await StaffApi.fromStorageState(STAFF.admin.storageState)
      try {
        await page.goto('/cases/resolve')
        await expect(page.getByRole('heading', { level: 1, name: 'Resolve case' })).toBeVisible()

        await admin.setRole(userId, PLATFORM_ROLES.moderator, reasonFor('downgrade mid-session'))

        await page.getByRole('textbox', { name: 'Case ID' }).fill('e2e-case-after-downgrade')
        await page
          .getByRole('textbox', { name: 'Reason' })
          .fill(reasonFor('resolve after downgrade'))
        await page.getByRole('button', { name: 'Resolve case…' }).click()
        await page.getByRole('alertdialog').getByRole('button', { name: 'Resolve case' }).click()

        await expectOnFindContent(page)
        await expect(
          page.getByRole('alert').filter({ hasText: 'Your moderation access changed.' })
        ).toBeVisible()
        await expect(sidebar(page).getByRole('link')).toHaveText(['Find content'])
      } finally {
        await admin.setRole(userId, PLATFORM_ROLES.senior, reasonFor('restore senior role'))
        await admin.dispose()
      }
    })
  })
})
