/**
 * Where the E2E stack lives. Every URL has an explicit port, so a run never attaches to the
 * regular development backend (8000) or console (4200). The database must be a throwaway one:
 * the suite seeds accounts into it, shifts moderation case dates and permanently deletes content.
 */
const LOCAL_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '::1'])
const ISOLATED_DATABASE_NAME = /e2e/i

const DEFAULT_CONSOLE_URL = 'http://localhost:14200'
const DEFAULT_BACKEND_URL = 'http://localhost:18000'

function explicitPort(name: string, value: string): string {
  const { port } = new URL(value)
  if (!port) throw new Error(`${name} must include an explicit port`)
  return port
}

/**
 * Refuses anything but a local database whose name contains "e2e" (the same rule as
 * `backend/prisma/seed-moderation-e2e.ts`), so the suite cannot touch a developer's data.
 */
function isolatedDatabaseUrl(value: string | undefined): string {
  if (!value) {
    throw new Error('E2E_DATABASE_URL is required: point it at a throwaway local database')
  }
  const url = new URL(value)
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  const databaseName = url.pathname.replace(/^\//, '')
  if (!LOCAL_HOSTNAMES.has(hostname) || !ISOLATED_DATABASE_NAME.test(databaseName)) {
    throw new Error(
      'E2E_DATABASE_URL must be a local database whose name contains "e2e" (an isolated database)'
    )
  }
  return value
}

const consoleUrl = process.env['E2E_CONSOLE_URL'] ?? DEFAULT_CONSOLE_URL
const backendUrl = process.env['E2E_BACKEND_URL'] ?? DEFAULT_BACKEND_URL

export const E2E_ENV = {
  consoleUrl,
  consoleOrigin: new URL(consoleUrl).origin,
  consolePort: explicitPort('E2E_CONSOLE_URL', consoleUrl),
  backendUrl,
  backendPort: explicitPort('E2E_BACKEND_URL', backendUrl),
  /** Validated on first use, so tools that only load the config (knip, --list) need no database. */
  get databaseUrl(): string {
    return isolatedDatabaseUrl(process.env['E2E_DATABASE_URL'])
  },
  /** Only the review links are parsed; the main app does not need to run. */
  mainAppUrl: 'http://localhost:3000',
} as const
