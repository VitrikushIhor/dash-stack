import { randomBytes } from 'node:crypto'
import { E2E_ENV } from './e2e-env'

const SIGNING_KEY_VERSION = 'moderation-e2e'
const signingKeys = JSON.stringify({ [SIGNING_KEY_VERSION]: randomBytes(32).toString('base64') })

/**
 * Environment for the E2E backend and its maintenance jobs. `DATABASE_URL` always points at the
 * isolated database, whatever the shell or a `backend/.env` says: dotenv and Nest's ConfigModule
 * never override variables that are already set. The JWT secrets are throwaway test values, as in
 * the CI "Vocabulary Browser E2E" job.
 */
export function backendEnvironment(): Record<string, string> {
  return {
    ...definedVariables(process.env),
    NODE_ENV: 'test',
    DATABASE_URL: E2E_ENV.databaseUrl,
    PORT: E2E_ENV.backendPort,
    CORS_ORIGINS: E2E_ENV.consoleOrigin,
    FRONTEND_URL: E2E_ENV.mainAppUrl,
    JWT_ACCESS_SECRET: 'moderation-e2e-access-secret',
    JWT_REFRESH_SECRET: 'moderation-e2e-refresh-secret',
    LEARNING_OPERATION_SIGNING_KEYS: signingKeys,
    LEARNING_OPERATION_ACTIVE_KEY_VERSION: SIGNING_KEY_VERSION,
    STORAGE_PROVIDER: 'local',
    ENABLE_LOGS: 'false',
  }
}

/** Playwright's `webServer.env` takes only defined strings. */
export function definedVariables(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)
  )
}
