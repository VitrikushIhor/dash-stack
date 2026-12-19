import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { Client } from 'pg'
import { E2E_ENV } from './e2e-env'
import { backendEnvironment } from './backend-environment'

const run = promisify(execFile)

/** One day past the 30-day evidence period (EPIC-11 "Час [DB]"). */
const EVIDENCE_SHIFT_DAYS = 31
const BACKEND_DIR = path.resolve(__dirname, '..', '..', '..', 'backend')

async function withClient<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: E2E_ENV.databaseUrl })
  await client.connect()
  try {
    return await work(client)
  } finally {
    await client.end()
  }
}

/** Returns a lookup that fails loudly for an account the seed did not create. */
export async function readUserIds(emails: readonly string[]): Promise<(email: string) => string> {
  const { rows } = await withClient((client) =>
    client.query<{ id: string; email: string }>(
      'SELECT id, email FROM "User" WHERE email = ANY($1::text[])',
      [emails]
    )
  )
  const ids = new Map(rows.map((row) => [row.email, row.id]))
  return (email) => {
    const id = ids.get(email)
    if (id === undefined) {
      throw new Error(
        `Seed the E2E accounts first (pnpm --filter admin-moderation e2e:seed): ${email}`
      )
    }
    return id
  }
}

/**
 * Moves a closed case 31 days into the past, so its evidence period is over. The CHECK
 * constraint needs `closed_at` on a closed case, so both dates move together.
 */
export async function expireCaseEvidence(caseId: string): Promise<void> {
  const { rowCount } = await withClient((client) =>
    client.query(
      `UPDATE learning_moderation_cases
       SET closed_at = closed_at - make_interval(days => $2::int),
           evidence_expires_at = evidence_expires_at - make_interval(days => $2::int)
       WHERE id = $1 AND closed_at IS NOT NULL`,
      [caseId, EVIDENCE_SHIFT_DAYS]
    )
  )
  if (rowCount !== 1) throw new Error(`Closed moderation case ${caseId} was not found`)
}

/** Runs the real maintenance job that drops evidence whose period is over. */
export async function runEvidenceCleanupJob(): Promise<void> {
  await run('pnpm', ['run', 'learning:cleanup:expired-moderation-evidence'], {
    cwd: BACKEND_DIR,
    env: backendEnvironment(),
    timeout: 120_000,
  })
}
