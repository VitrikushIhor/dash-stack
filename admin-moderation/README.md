# admin-moderation

Learning moderation console for platform staff: Angular 22, zoneless, standalone, with Vitest as the unit runner.

- Architecture: [`docs/admin-moderation/ARCHITECTURE.md`](../docs/admin-moderation/ARCHITECTURE.md)
- Decision record: [ADR-0013](../docs/adr/0013-admin-moderation-angular-app.md)
- Work items: [`docs/scrum/backlog/admin-moderation.md`](../docs/scrum/backlog/admin-moderation.md)
- Known shortcuts (no pre-commit hook, no Docker image yet): [TD-009](../docs/tech-debt/TD-009-admin-moderation-workspace-integration.md)

## Requirements

- **Node** `^22.22.3`, `^24.15.0` or `>=26` (Angular 22). Run `nvm use` in this folder to pick up `.nvmrc`. The rest of the repo still runs on older 22.x, but this package does not.
- **pnpm** as pinned in the root `package.json`. Install from the repo root with `pnpm install`.

## Run against the local backend

1. Start PostgreSQL and the backend (`pnpm --filter backend dev`) on `http://localhost:8000`.
2. Make sure `CORS_ORIGINS` in `backend/.env` contains `http://localhost:4200`, as in `backend/.env.example`. The backend's `CsrfOriginGuard` checks `Origin` on every non-GET request, and every GraphQL call is a POST. Without this entry, every request fails with 403 "Request origin is not trusted".
3. Start the console:

   ```bash
   pnpm --filter admin-moderation start
   ```

   It serves on `http://localhost:4200`. `proxy.conf.json` forwards `/graphql` and `/api` to the backend, so the browser sends requests only to its own origin.

## Signing in

Sign in on the console's own page at `/sign-in` (email and password). The session cookies are the same ones the main app uses, and the dev proxy forwards them to the backend.

The account needs a platform role:

- **First administrator:** run `pnpm --filter backend learning:platform:bootstrap-admin` with these variables set:
  - `LEARNING_FIRST_PLATFORM_ADMIN_USER_ID` (an existing, verified account);
  - `LEARNING_FIRST_PLATFORM_ADMIN_REASON`;
  - `LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION=BOOTSTRAP_FIRST_PLATFORM_ADMIN`.

  It grants `PLATFORM_ADMIN` once.

- **Moderator and senior moderator:** assign them as the administrator on `/roles`. For E2E, seeded staff accounts per role exist (see "E2E smoke tests").

## Scripts

| Script                    | What it does                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `start`                   | `ng serve` on port 4200 with the proxy                                 |
| `build`                   | Production build into `dist/admin-moderation`                          |
| `test`                    | Vitest unit tests, single run                                          |
| `type-check`              | `tsc --noEmit` for app, spec and e2e configs                           |
| `e2e:seed`                | Migrate and seed the isolated E2E database                             |
| `e2e`                     | Playwright E2E smoke per role (isolated stack only)                    |
| `lint`                    | ESLint with Sheriff module boundaries                                  |
| `format` / `format:check` | Prettier                                                               |
| `validate`                | `graphql:check`, `type-check`, `lint`, `format:check`, `test`, `build` |

## E2E smoke tests (AM7-T2)

Playwright specs live in `e2e/` (`*.e2e.ts`, plus the `staff.setup.ts` setup project). They are type-checked by `tsconfig.e2e.json` and linted with the rest of the package; Vitest never sees them (it only picks `src/**/*.spec.ts`).

**They run only against an isolated stack.** Never point them at your development database: the run seeds accounts, moves moderation case dates 31 days back and permanently deletes content.

- `E2E_DATABASE_URL` must be a **local** database whose name contains **`e2e`**; `e2e/support/e2e-env.ts` and `backend/prisma/seed-moderation-e2e.ts` refuse anything else.
- Playwright starts its own backend on `http://localhost:18000` (`DATABASE_URL` forced to `E2E_DATABASE_URL`, throwaway JWT and signing keys) and its own console on `http://localhost:14200` (proxy `e2e/proxy.conf.mjs`). It never reuses a running server, so the dev stack on 8000/4200 is not touched.

```bash
# 1. A throwaway Postgres (remove it afterwards with `docker rm -f am-e2e-db`)
docker run -d --rm --name am-e2e-db -e POSTGRES_USER=am_e2e -e POSTGRES_PASSWORD=am_e2e \
  -e POSTGRES_DB=am_e2e -p 127.0.0.1:55433:5432 postgres:16
export E2E_DATABASE_URL=postgresql://am_e2e:am_e2e@127.0.0.1:55433/am_e2e

# 2. Migrations + staff accounts (bootstraps the E2E administrator)
pnpm --filter admin-moderation e2e:seed

# 3. Chromium once, then the suite (one worker)
pnpm --filter admin-moderation exec playwright install chromium
pnpm --filter admin-moderation e2e
```

Accounts (password `secret42`): `moderation-{admin,senior,moderator,downgrade,norole,target,author}-e2e@dashstack.app`. The setup project restores the roles (senior, moderator, downgrade = senior, target = none) and the author publishes three fresh tests per run, so runs can repeat on the same database without a reset.

| Spec                   | Flow                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `find-review.e2e.ts`   | Moderator: find by main-app link → read-only test review                                           |
| `block-resolve.e2e.ts` | Senior: preview → block lineage → receipt; Admin: resolve the case                                 |
| `purge.e2e.ts`         | Admin: purge refused as evidence → 31-day DB shift + evidence cleanup job → purge → audit row      |
| `roles-audit.e2e.ts`   | Admin: assign and revoke a role → both events in the audit log                                     |
| `access.e2e.ts`        | No role → Access denied; Moderator → admin routes redirect; Senior downgraded mid-session → banner |

**CI.** The "Admin Moderation Browser E2E" job in `.github/workflows/ci.yml` runs these steps on changes under `admin-moderation/**`, `backend/**` or root tooling. It uses a `postgres:16` service with the database `moderation_e2e`, then runs `e2e:seed`, `playwright install --with-deps chromium` and `e2e`. On failure it uploads `playwright-report` and `test-results` as the `admin-moderation-playwright-artifacts` artifact. "Validate (admin-moderation)" runs `validate` on changes under `admin-moderation/**`, `backend/schema/**`, `frontend/src/shared/styles/**` or root tooling.
