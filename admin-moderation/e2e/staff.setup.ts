import { expect, test as setup, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  AUTHOR,
  ROLE_HOLDERS,
  ROLE_TARGET,
  RUN_FIXTURE_FILE,
  STAFF,
  type StaffAccount,
} from './support/accounts'
import { expectOnFindContent, signIn } from './support/console-page'
import { readUserIds } from './support/isolated-database'
import type { RunFixture } from './support/run-fixture'
import { StaffApi } from './support/staff-api'

const RESET_REASON = 'Moderation console E2E run setup'
const USER_EMAILS = [STAFF.admin.email, ROLE_TARGET.email, ...ROLE_HOLDERS.map((a) => a.email)]

setup.describe.configure({ mode: 'serial' })

async function saveSession(page: Page, account: StaffAccount): Promise<void> {
  await signIn(page, account)
  await expectOnFindContent(page)
  await page.context().storageState({ path: account.storageState })
}

setup('administrator signs in and restores the staff roles', async ({ page }) => {
  mkdirSync(path.dirname(RUN_FIXTURE_FILE), { recursive: true })
  const userId = await readUserIds(USER_EMAILS)

  await saveSession(page, STAFF.admin)
  const admin = await StaffApi.fromStorageState(STAFF.admin.storageState)
  try {
    await Promise.all([
      ...ROLE_HOLDERS.map((account) =>
        admin.setRole(userId(account.email), account.role, RESET_REASON)
      ),
      admin.setRole(userId(ROLE_TARGET.email), null, RESET_REASON),
    ])
  } finally {
    await admin.dispose()
  }
})

for (const account of ROLE_HOLDERS) {
  setup(`${account.key} signs in`, async ({ page }) => {
    await saveSession(page, account)
  })
}

setup('author publishes the tests to moderate', async () => {
  const userId = await readUserIds(USER_EMAILS)
  const author = await StaffApi.signIn(AUTHOR)
  try {
    const stamp = Date.now()
    const publish = async (name: string) => {
      const title = `E2E ${name} ${stamp}`
      return { id: await author.createPublicTest(title), title }
    }
    const fixture: RunFixture = {
      userIds: {
        admin: userId(STAFF.admin.email),
        senior: userId(STAFF.senior.email),
        downgrade: userId(STAFF.downgrade.email),
        target: userId(ROLE_TARGET.email),
      },
      tests: {
        review: await publish('review'),
        block: await publish('block'),
        purge: await publish('purge'),
      },
    }
    writeFileSync(RUN_FIXTURE_FILE, JSON.stringify(fixture, null, 2))
    expect(fixture.tests.purge.id).toBeTruthy()
  } finally {
    await author.dispose()
  }
})
