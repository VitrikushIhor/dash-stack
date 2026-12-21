# ADR-0013: Build the Learning moderation console as a separate Angular app

- Status: Accepted
- Date: 2026-12-16
- Scope: new workspace package `admin-moderation/`, Learning moderation and platform administration UI
- Related: [Learning architecture](0010-learning-tests-and-topics.md), [GraphQL codegen](0011-learning-graphql-codegen.md), [moderation logic map](../design-system/moderation-ui-logic-map.md), [design handoff](../design-system/moderation/README.md), [architecture](../admin-moderation/ARCHITECTURE.md), [backlog](../scrum/backlog/admin-moderation.md), [TD-009](../tech-debt/TD-009-admin-moderation-workspace-integration.md)

## Context

The backend already exposes every operation the moderation console needs (`reviewLearningTest`, `reviewLearningTopic`, `previewLearningTestLineageBlockImpact`, `blockLearningTestLineage`, `resolveLearningModerationCase`, `purgeLearningContent`, the platform role operations and `learningPlatformAuditEvents`). All of them are GraphQL-only, in `backend/schema/learning.graphql`. The product owner decided on 2026-12-10 that the console is a separate **Angular** app for platform staff and is not part of the Next.js frontend. The design handoff (22 artboards, Spartan UI v1) was merged in #197.

The owner wants the app placed next to `frontend/` and `backend/` now. Deployment, auth across domains and CI wiring come later.

## Decision

1. **Placement.** A new pnpm workspace package `admin-moderation/` (Angular CLI workspace, not Nx). It is added to `pnpm-workspace.yaml` and shares the root lockfile. Docker, Sonar and deployment are **not** wired now; that is tracked as TD-009. CI and pre-commit validation were wired later (see TD-009).
2. **Framework.** Angular **22.x** (latest stable; 22.3 on 2026-12-16), standalone APIs only, **zoneless** (default since v21), **OnPush** (default since v22), `inject()`, signal inputs/outputs/`model()`, built-in control flow, **Signal Forms** (stable since v22) for every form. RxJS only where streams add value: request cancellation, retries, `exhaustMap` against double submit.
3. **UI.** **Spartan UI** 1.x (`@spartan-ng/brain` 1.11 supports Angular `>=21 <23`; Helm components copied into the app) on Tailwind CSS 4, icons from `@ng-icons/lucide`. Design tokens are the main app's `theme.css` and `palettes.css`.
4. **Tables and lists.** **TanStack Table v9** (`@tanstack/angular-table`, `injectTable`, signal-backed state) for every data table, styled with Helm table parts. **CDK virtual scroll** for lists that can grow without bound (audit log, lineage preview, role assignments).
5. **Architecture.** **Domain-driven design** in one app: `shell/`, `domains/<bounded-context>/{feature-*,ui,data,model}` and `shared/`. Layer and domain boundaries are enforced with **Sheriff** (`@softarc/eslint-plugin-sheriff`).
6. **State.** **NgRx SignalStore** (`@ngrx/signals` 22): one store per feature. A shell-level `AccessStore` holds the signed-in staff role. `rxMethod` handles mutation flows.
7. **API.** **GraphQL without Apollo**, following ADR-0011. GraphQL Code Generator (`typescript-operations` + `typed-document-node`, same pinned versions and `documentMode: 'string'` as `frontend`) validates `.graphql` operations against `backend/schema/learning.graphql` and generates typed string documents, so no GraphQL parser or printer ships to the browser. A thin `GraphqlClient` runs over `HttpClient` (`withFetch()`). Reads use `httpResource` with a POST request. Mutations go through the client inside stores. `LearningJSON` content is validated at runtime with Zod. Errors are mapped from `extensions.code` to typed domain errors.
8. **Tests.** Vitest (Angular CLI default) with `@testing-library/angular`; Playwright for E2E, like the rest of the repo.
9. **Agent tooling.** The official `angular-developer` and `angular-new-app` skills (angular/skills), the official `spartan` skill and the Angular CLI and Spartan MCP servers are installed for agents working in this package (local agent config, like the existing frontend and backend rules).

## Alternatives considered

- **Add the console to the Next.js frontend.** Rejected by the product owner (separate app, separate audience). The closed PRs #112 and #123 stay as UX reference only.
- **REST endpoints for the console.** Would duplicate ten GraphQL operations and their security tests in the backend. Rejected.
- **Apollo Angular 14** (`apollo-angular` 14.2 supports Angular 22). Its normalized cache is not needed: reads are by ID, writes need explicit control over idempotency keys and retries, and a second cache layer would hide stale-state bugs after access loss. Kept as a fallback if subscriptions or cache sharing become necessary.
- **Nx workspace.** Gives module boundaries and generators. Rejected for now: one app does not justify a second build system. Sheriff gives the same boundary checks on top of the Angular CLI.
- **Plain signal services instead of SignalStore.** Fewer dependencies, but every feature would invent its own request-status and mutation pattern. SignalStore custom features (`withRequestStatus`, `withMutation`) make the flows uniform.
- **Reactive Forms.** Still supported, but Signal Forms are stable in v22 and fit a zoneless, signal-first app. Spartan documents Signal Forms with `hlmField`.

## Consequences

- **Node.** Angular 22 needs Node `^22.22.3`, `^24.15.0` or `>=26`. The local machine runs 22.12 and must be upgraded before AM0-T1. CI uses `'22'` (latest 22.x) and is unaffected.
- **Missing API.** The console could not learn the staff role up front (logic map §11 G1). AM-B1 added `myLearningPlatformRole` (PR #228).
- **Session.** The console has its own email and password sign-in page (`/sign-in`) on the existing `POST /api/auth/login`, decided by the owner on 2026-12-18. It reuses the backend's cookie session, with no new auth API and no OAuth. In development the app proxies `/graphql` and `/api` to the backend. The backend `CsrfOriginGuard` checks `Origin` on every POST, so `CORS_ORIGINS` must include `http://localhost:4200` in development. The production domain and cookie scope (G6) are still deferred to TD-009.
- **Two copies of generated types.** `frontend` and `admin-moderation` generate separately from the same SDL. `pnpm --filter backend learning:schema` stays the single source, and drift fails each package's `graphql:check`.
- **Unverified interop.** Two integrations need a spike before feature work (AM0-T4):
  - Signal Forms `[formField]` with Spartan Brain checkbox, select and radio group;
  - TanStack Table rows rendered through `cdk-virtual-scroll-viewport` with correct table semantics.
