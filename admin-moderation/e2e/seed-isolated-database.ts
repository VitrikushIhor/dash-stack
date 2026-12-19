/**
 * Prepares the isolated E2E database: applies the backend migrations and seeds the staff
 * accounts (`backend/prisma/seed-moderation-e2e.ts`). Reads only `E2E_DATABASE_URL`, which must be
 * a local database whose name contains "e2e", and passes it to the backend as `DATABASE_URL`, so a
 * `backend/.env` cannot redirect the migrations to a developer's database.
 *
 * Run: `E2E_DATABASE_URL=... pnpm --filter admin-moderation e2e:seed`
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { E2E_ENV } from './support/e2e-env.ts'

const backendDir = fileURLToPath(new URL('../../backend/', import.meta.url))
const env = { ...process.env, DATABASE_URL: E2E_ENV.databaseUrl }

function pnpmScriptPath(): string {
  const script = process.env['npm_execpath']
  if (!script) {
    throw new Error('Run this script through pnpm: pnpm --filter admin-moderation e2e:seed')
  }
  return script
}

const pnpmScript = pnpmScriptPath()

const isScript = /\.[cm]?js$/.test(pnpmScript)

function backend(args: readonly string[]): void {
  const [file, fileArgs] = isScript
    ? [process.execPath, [pnpmScript, ...args]]
    : [pnpmScript, [...args]]
  execFileSync(file, fileArgs, { cwd: backendDir, env, stdio: 'inherit' })
}

backend(['run', 'migrate:deploy'])
backend(['exec', 'ts-node', '-r', 'tsconfig-paths/register', 'prisma/seed-moderation-e2e.ts'])
