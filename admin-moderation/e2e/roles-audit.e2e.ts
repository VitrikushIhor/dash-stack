import { expect, test } from '@playwright/test'
import { STAFF } from './support/accounts'
import { reasonFor } from './support/console-page'
import { readRunFixture } from './support/run-fixture'

test.use({ storageState: STAFF.admin.storageState })

test.describe('Administrator manages platform roles and reads the audit log', () => {
  test('should assign and revoke a role, then show both events in the audit log', async ({
    page,
  }) => {
    const targetId = readRunFixture().userIds.target
    const assignReason = reasonFor('assign moderator')
    const revokeReason = reasonFor('revoke moderator')

    await page.goto('/roles')
    await expect(page.getByRole('heading', { level: 1, name: 'Platform roles' })).toBeVisible()
    await page.getByRole('button', { name: 'Assign role…' }).click()
    const assignDialog = page.getByRole('alertdialog')
    await assignDialog.getByRole('textbox', { name: 'User ID' }).fill(targetId)
    await assignDialog.getByRole('textbox', { name: 'Reason' }).fill(assignReason)
    await assignDialog.getByRole('button', { name: 'Assign role' }).click()
    await expect(page.getByRole('heading', { name: 'Role assigned' })).toBeVisible()

    await page.getByRole('button', { name: `Revoke… ${targetId}` }).click()
    const revokeDialog = page.getByRole('alertdialog')
    await revokeDialog.getByRole('textbox', { name: 'Reason' }).fill(revokeReason)
    await revokeDialog.getByRole('button', { name: 'Revoke role' }).click()
    await expect(page.getByRole('heading', { name: 'Role revoked' })).toBeVisible()
    await expect(page.getByRole('button', { name: `Revoke… ${targetId}` })).toHaveCount(0)

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Audit log' })
      .click()
    await expect(page).toHaveURL('/audit')
    await expect(
      page.getByRole('row').filter({ hasText: assignReason }).filter({ hasText: 'Role assigned' })
    ).toBeVisible()
    await expect(
      page.getByRole('row').filter({ hasText: revokeReason }).filter({ hasText: 'Role revoked' })
    ).toBeVisible()
  })
})
