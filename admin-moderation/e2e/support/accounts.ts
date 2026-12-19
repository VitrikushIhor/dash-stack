import path from 'node:path'

/** Seeded by `backend/prisma/seed-moderation-e2e.ts`. */
export const E2E_PASSWORD = 'secret42'

const AUTH_DIR = path.resolve(__dirname, '..', '.auth')

export const PLATFORM_ROLES = {
  moderator: 'MODERATOR',
  senior: 'SENIOR_MODERATOR',
  admin: 'PLATFORM_ADMIN',
} as const

export type PlatformRole = (typeof PLATFORM_ROLES)[keyof typeof PLATFORM_ROLES]

export type Account = {
  readonly key: string
  readonly email: string
}

export type StaffAccount = Account & {
  readonly role: PlatformRole
  readonly storageState: string
}

function staff(key: string, role: PlatformRole): StaffAccount {
  return {
    key,
    email: `moderation-${key}-e2e@dashstack.app`,
    role,
    storageState: path.join(AUTH_DIR, `${key}.json`),
  }
}

export const STAFF = {
  admin: staff('admin', PLATFORM_ROLES.admin),
  senior: staff('senior', PLATFORM_ROLES.senior),
  moderator: staff('moderator', PLATFORM_ROLES.moderator),
  /** A senior moderator who loses the role while a page is open. */
  downgrade: staff('downgrade', PLATFORM_ROLES.senior),
} as const

/** Staff whose role the setup restores before every run (the admin is bootstrapped by the seed). */
export const ROLE_HOLDERS = [STAFF.senior, STAFF.moderator, STAFF.downgrade] as const

export const NO_ROLE: Account = { key: 'norole', email: 'moderation-norole-e2e@dashstack.app' }

/** Gets a role in the roles flow and loses it again; has no role between runs. */
export const ROLE_TARGET: Account = {
  key: 'target',
  email: 'moderation-target-e2e@dashstack.app',
}

/** Owns every test the suite moderates, so no staff account moderates its own content. */
export const AUTHOR: Account = { key: 'author', email: 'moderation-author-e2e@dashstack.app' }

/** IDs and content created by the setup project for this run. */
export const RUN_FIXTURE_FILE = path.join(AUTH_DIR, 'run-fixture.json')
