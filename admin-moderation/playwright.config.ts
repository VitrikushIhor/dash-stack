import { defineConfig, devices } from '@playwright/test'
import { backendEnvironment, definedVariables } from './e2e/support/backend-environment'
import { E2E_ENV } from './e2e/support/e2e-env'

/**
 * E2E smoke per role (AM7-T2). Runs only against an isolated stack: a throwaway database
 * (`E2E_DATABASE_URL`, see e2e-env.ts), its own backend on 18000 and its own console on 14200.
 * One worker, because the flows share the seeded staff accounts and their roles.
 */
/** Without an isolated database the backend must not start (it would fall back to backend/.env). */
const backendCommand = process.env['E2E_DATABASE_URL']
  ? { command: 'pnpm --filter backend start', env: backendEnvironment() }
  : {
      command:
        'node -e "console.error(\'Set E2E_DATABASE_URL to an isolated database (README: E2E smoke tests)\'); process.exit(1)"',
    }

export default defineConfig({
  testDir: './e2e',
  testMatch: /\.(e2e|setup)\.ts$/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env['CI']
    ? [['line'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: E2E_ENV.consoleUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /staff\.setup\.ts$/ },
    {
      name: 'chromium',
      testMatch: /\.e2e\.ts$/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      ...backendCommand,
      cwd: '..',
      url: `${E2E_ENV.backendUrl}/api/health`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `pnpm exec ng serve --port ${E2E_ENV.consolePort} --proxy-config e2e/proxy.conf.mjs`,
      url: `${E2E_ENV.consoleUrl}/sign-in`,
      reuseExistingServer: false,
      env: {
        ...definedVariables(process.env),
        E2E_BACKEND_URL: E2E_ENV.backendUrl,
        NG_CLI_ANALYTICS: 'false',
      },
      timeout: 180_000,
    },
  ],
})
