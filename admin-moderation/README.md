# admin-moderation

Learning moderation console for platform staff: Angular 22, zoneless, standalone, with Vitest as the unit runner.

- Architecture: [`docs/admin-moderation/ARCHITECTURE.md`](../docs/admin-moderation/ARCHITECTURE.md)
- Decision record: [ADR-0013](../docs/adr/0013-admin-moderation-angular-app.md)
- Work items: [`docs/scrum/backlog/admin-moderation.md`](../docs/scrum/backlog/admin-moderation.md)
- Known shortcuts (no CI job, no Docker image yet): [TD-009](../docs/tech-debt/TD-009-admin-moderation-workspace-integration.md)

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

Until the console's own sign-in page lands (card AM2-F3), sign in on the main app at `http://localhost:3000`. Cookies are not port-scoped, so the same `localhost` session reaches the console through the proxy.

The account needs a platform role:

- **First administrator:** run `pnpm --filter backend learning:platform:bootstrap-admin` with these variables set:
  - `LEARNING_FIRST_PLATFORM_ADMIN_USER_ID` (an existing, verified account);
  - `LEARNING_FIRST_PLATFORM_ADMIN_REASON`;
  - `LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION=BOOTSTRAP_FIRST_PLATFORM_ADMIN`.

  It grants `PLATFORM_ADMIN` once.

- **Moderator and senior moderator:** assign them with the `changeLearningPlatformRole` mutation as the administrator, until the roles screen (AM6-F1) exists. Seeded staff accounts per role come with AM7-T2.

## Scripts

| Script                    | What it does                                          |
| ------------------------- | ----------------------------------------------------- |
| `start`                   | `ng serve` on port 4200 with the proxy                |
| `build`                   | Production build into `dist/admin-moderation`         |
| `test`                    | Vitest unit tests, single run                         |
| `type-check`              | `tsc --noEmit` for app and spec configs               |
| `lint`                    | Placeholder until AM0-T3 adds ESLint and Sheriff      |
| `format` / `format:check` | Prettier                                              |
| `validate`                | `type-check`, `lint`, `format:check`, `test`, `build` |
