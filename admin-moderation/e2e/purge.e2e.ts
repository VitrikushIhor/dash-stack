import { expect, test, type Page } from '@playwright/test'
import { STAFF } from './support/accounts'
import { reasonFor } from './support/console-page'
import { expireCaseEvidence, runEvidenceCleanupJob } from './support/isolated-database'
import { readRunFixture } from './support/run-fixture'
import { StaffApi } from './support/staff-api'

test.use({ storageState: STAFF.admin.storageState })

async function requestPurge(page: Page, reason: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Reason' }).fill(reason)
  await page.getByRole('textbox', { name: 'Type DELETE to confirm' }).fill('DELETE')
  await page.getByRole('button', { name: 'Delete permanently' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete permanently' }).click()
}

test.describe('Administrator purges content after the evidence period', () => {
  test('should keep a closed case as evidence for 30 days, then delete the test', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    const { purge } = readRunFixture().tests
    const senior = await StaffApi.fromStorageState(STAFF.senior.storageState)
    const admin = await StaffApi.fromStorageState(STAFF.admin.storageState)
    try {
      const caseId = await senior.blockLineage(purge.id, reasonFor('block before purge'))
      await admin.resolveCase(caseId, reasonFor('resolve before purge'))

      await page.goto(`/deletion?kind=test&targetId=${purge.id}`)
      await expect(page.getByRole('textbox', { name: 'Target ID' })).toHaveValue(purge.id)
      await requestPurge(page, reasonFor('purge during evidence period'))
      const dialog = page.getByRole('alertdialog')
      await expect(dialog.getByRole('alert')).toContainText('This content is kept as evidence.')
      await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toBeHidden()

      await expireCaseEvidence(caseId)
      await runEvidenceCleanupJob()

      const purgeReason = reasonFor('purge after evidence period')
      await requestPurge(page, purgeReason)
      await expect(page.getByText('Deleted 1 test and 0 attempts')).toBeVisible()

      await page.goto('/audit')
      await expect(
        page
          .getByRole('row')
          .filter({ hasText: purgeReason })
          .filter({ hasText: 'Test permanently deleted' })
      ).toBeVisible()
    } finally {
      await Promise.all([senior.dispose(), admin.dispose()])
    }
  })
})
