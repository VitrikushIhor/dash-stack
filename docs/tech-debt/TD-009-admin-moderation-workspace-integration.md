# TD-009: admin-moderation is a workspace member without full repo integration

- Status: open
- Area: `admin-moderation/` (Angular moderation console), root tooling, CI, deployment
- Found: 2026-12-16, while planning the console ([ADR-0013](../adr/0013-admin-moderation-angular-app.md))
- Breaks a project rule: no. This is a deliberate shortcut: the owner wants the app placed next to `frontend/` and `backend/` now and wired in properly later.

## Problem

`admin-moderation/` is added to `pnpm-workspace.yaml` and shares the root lockfile, but the rest of the repo does not know about it yet. Several things are intentionally missing or improvised.

## Where

1. **CI (done).** `.github/workflows/ci.yml` detects `admin-moderation/**`, `backend/schema/**` and `frontend/src/shared/styles/**`. On those changes (or root tooling changes) "Validate (admin-moderation)" runs `pnpm --filter admin-moderation validate`. "Admin Moderation Browser E2E" also runs on any `backend/**` change: a `postgres:16` service, `e2e:seed`, Chromium, the Playwright suite, and the report uploaded on failure. No Sonar step is wired for the package yet.
2. **Pre-commit (done).** The hook runs `validate` for `frontend`, `backend` and `admin-moderation`; `lint-staged` formats and lints the console's staged files, and the root `pnpm lint` includes `lint:admin`. Root `knip` still does not cover the console.
3. **Docker and deployment.** No image, no compose service, no hosting decision.
4. **Production auth (logic map §11 G6).** The flow is decided: the console has its own email and password sign-in on `POST /api/auth/login` (ARCHITECTURE.md §9.1, AM2-F3). Still open for production:
   - the console's domain;
   - cookie scope: the auth cookies are host-only and `SameSite=Lax`, so the console must be served from the API's host or behind the same proxy;
   - the production `CORS_ORIGINS` entry;
   - a CSRF review.
5. **Design tokens.** `styles.css` imports `../../frontend/src/shared/styles/theme.css` and `palettes.css` through a cross-package relative path.
6. **Duplicated runtime schemas.** The Zod schemas for `LearningJSON` content (question types, groups, materials) are copied from `frontend/src/entities/learning/model/` (test content since AM3-F2: `domains/content-review/model/test-content.schema.ts`; topic content and materials since AM3-F3: `topic-content.schema.ts`, which accepts any link `href` and neutralises non-http(s) links at render time instead of rejecting the topic). `shared/api/backend-error-messages.ts` copies the moderation texts of the backend's `LEARNING_ERRORS` to recover specific error codes, because GraphQL errors carry only a generic `extensions.code`; a changed backend message silently falls back to the generic code. `backend-error-messages.spec.ts` now fails when a copied message is missing from the backend's `learning-errors.ts`, and CI runs the console's checks when that file changes. The lineage preview (AM4-F1) needs no new entries: its four messages (senior role, own test, own case, review reason) were already mapped; it also reads the unmapped "Moderation review request is invalid" (`BAD_REQUEST`) on a later page as a changed lineage, so a different backend code for a moved cursor would need a new mapping. The lineage block (AM4-F2) needs no new entries either: its six messages (senior role for block, own test, own case, already blocked, scope changed, membership changed) were already mapped; the unmapped "Learning test not found" arrives as `NOT_FOUND`, and "Idempotency key was already used for a different operation" (`CONFLICT`, unreachable because the key follows the submitted values) falls back to the retryable network copy. The block confirmation constant `CONFIRM_LEARNING_LINEAGE_BLOCK` is copied into `lineage-moderation/model/block-lineage.model.ts`. Case resolution (AM5-F1) needs no new entries: its six messages (senior role for resolution, not found, not open, own case, own content, scope unresolvable) were already mapped; "Invalid moderation case resolution request" (`BAD_REQUEST`, unreachable because the form validates the same limits) and "Idempotency key was already used for a different operation" fall back to the retryable network copy. The resolution confirmation constant `CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION` and the `CLOSED` case state are copied into `moderation-cases/model/resolve-case.model.ts`. Permanent deletion (AM5-F2) needs no new entries: its five messages (admin role for purge, own content, under moderation, retained as evidence, pinned in topic) were already mapped, and `PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE` joined `ROLE_ERROR_CODES`; "Learning test not found" / "Learning topic not found" arrive as `NOT_FOUND`, while "Invalid permanent deletion request" (`BAD_REQUEST`, unreachable because the form validates the same limits) and "Idempotency key was already used for a different operation" fall back to the retryable network copy. The purge confirmation constant `CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION` and the `TEST` / `TOPIC` target kinds are copied into `content-deletion/model/purge-content.model.ts`, and the `/deletion` query names (`kind`, `targetId`) are duplicated there from `content-review/model/review-actions.model.ts`. Platform roles (AM6-F1) need no new entries: target not found, revision conflict, last administrator, invalid change, invalid revocation and the admin role were already mapped; "Idempotency key was already used for a different operation" falls back to the retryable network copy. The role confirmation constant `CONFIRM_PLATFORM_ROLE_CHANGE` is copied into `platform-admin/model/platform-role.model.ts`, and the role labels (`PLATFORM_ROLE_LABELS`) duplicate the shell's, because domains never import the shell. The audit log (AM6-F2) needs no new entries: the admin role was already mapped, and "Invalid platform audit event page" / "Invalid platform audit event cursor" (`BAD_REQUEST`) fall back to the retryable network copy. The backend's audit action, target kind, system actor and system reason values are copied into `platform-admin/model/audit-event.model.ts`, and the review routes (`/tests`, `/topics`) and the `/cases/resolve` `caseId` query name are duplicated there from `content-review` and `moderation-cases`. The case ID behind "Resolve case…" is no longer derived in the console: the backend returns `LearningPlatformAuditEvent.caseId` (a `MODERATION_CASE` target, or the case a `MODERATION_LINEAGE_BLOCKED` event opened), so the console only reads that field.
7. **Two codegen outputs and a shared Vitest.** `frontend` and `admin-moderation` each generate GraphQL types from `backend/schema/learning.graphql`. Both pin the same codegen versions (ADR-0011), and both use the same Vitest major: with two majors, pnpm hoists one of them and `@testing-library/jest-dom`'s `declare module 'vitest'` augments the wrong copy. An upgrade of either tool must change both packages in one PR.
8. **Node version.** Angular 22 needs Node `^22.22.3` or `^24.15`. The repo has no root `engines` or `.nvmrc`, so a developer on an older 22.x gets install or runtime errors only in this package.
9. **Root scripts.** `pnpm lint` at the root covers the app (`lint:admin`); `pnpm knip` does not.

## Why it matters

- Token or content-schema changes in `frontend` can silently break the console's look or rendering.
- The console cannot be released until its production domain, cookie scope and deployment are decided.

## Proposal

- **Short term**, when the first feature cards land:
  - ~~add a CI job filtered on `admin-moderation/**` that runs `pnpm --filter admin-moderation validate`~~ (done, with the E2E job);
  - ~~add the package to the pre-commit hook and to root `lint`~~ (done); root `knip` is still open.
- **Tokens and schemas:** move them into a shared workspace package (for example `packages/learning-contracts` and `packages/design-tokens`), and make both apps depend on it.
- **Auth:** write an ADR for the production domain and cookie scope once hosting is known. The sign-in flow itself is already decided.
- **Node:** add a root `.nvmrc` and `engines` once the whole repo moves to Node 22.22+ or 24.

## Scope and risks

- The pre-commit change is small.
- The shared packages touch `frontend` imports. Do them as a separate refactor with the FSD rules in mind.
- The auth decision affects backend CORS and cookie settings, so it needs a security review.
