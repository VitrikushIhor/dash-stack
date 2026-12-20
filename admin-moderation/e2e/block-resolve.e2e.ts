import { expect, test } from '@playwright/test'
import { STAFF } from './support/accounts'
import { reasonFor } from './support/console-page'
import { readRunFixture } from './support/run-fixture'

test.use({ storageState: STAFF.senior.storageState })

test.describe('Senior moderator blocks a lineage and an administrator resolves the case', () => {
  test('should block the lineage and close the opened case from its audit row', async ({
    page,
    browser,
  }) => {
    const { block } = readRunFixture().tests
    await page.goto(`/tests/${block.id}`)
    await expect(page.getByRole('heading', { level: 1, name: block.title })).toBeVisible()
    await page.getByRole('link', { name: 'Preview lineage block' }).click()

    await expect(page).toHaveURL(`/tests/${block.id}/lineage`)
    await expect(
      page.getByRole('heading', { level: 2, name: '1 test will be blocked' })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Block lineage…' }).click()

    const blockReason = reasonFor('block lineage')
    const blockDialog = page.getByRole('alertdialog')
    await blockDialog.getByRole('textbox', { name: 'Reason' }).fill(blockReason)
    const acknowledge = blockDialog.getByRole('checkbox', {
      name: 'I understand this blocks 1 test',
    })
    await acknowledge.click()
    await expect(acknowledge).toBeChecked()
    await blockDialog.getByRole('button', { name: 'Block lineage' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Lineage blocked' })).toBeVisible()
    const resolveLater = page.getByRole('link', { name: 'Resolve this case later…' })
    const caseId = new URL(
      (await resolveLater.getAttribute('href')) ?? '',
      page.url()
    ).searchParams.get('caseId')
    expect(caseId).toBeTruthy()

    const adminContext = await browser.newContext({ storageState: STAFF.admin.storageState })
    const admin = await adminContext.newPage()
    await admin.goto('/audit')
    await admin
      .getByRole('row')
      .filter({ hasText: blockReason })
      .filter({ hasText: 'Lineage blocked' })
      .getByRole('link', { name: `Resolve case… ${caseId}` })
      .click()
    await expect(admin).toHaveURL(`/cases/resolve?caseId=${caseId}`)
    await expect(admin.getByRole('textbox', { name: 'Case ID' })).toHaveValue(caseId ?? '')
    await admin.getByRole('textbox', { name: 'Reason' }).fill(reasonFor('resolve case'))
    await admin.getByRole('button', { name: 'Resolve case…' }).click()
    await admin.getByRole('alertdialog').getByRole('button', { name: 'Resolve case' }).click()

    await expect(
      admin.getByText('Case closed · 1 test and 0 topic restrictions lifted')
    ).toBeVisible()
    await adminContext.close()
  })
})
