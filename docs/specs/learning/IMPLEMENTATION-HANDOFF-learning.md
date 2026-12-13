# Learning — implementation handoff

Updated: 2026-12-05. Status: standalone single-choice authoring and player flow is merged in PR #44. This is an intermediate increment, not completion of Learning v1.

## Product baseline

The [feature specification](FEATURE-SPEC-learning.md) is the product source of truth. The [question contract](QUESTION-CONTRACTS-learning.md) defines scoring and answer shapes; the [state contract](STATE-AND-ACCESS-learning.md) defines access and lifecycle. The [ADR](../../adr/0010-learning-tests-and-topics.md) describes architecture, and the [implementation plan](IMPLEMENTATION-PLAN-learning.md) defines delivery order.

The latest decisions are recorded: attempts are created only on whole-test submission; no answers are persisted before submission; author drafts save explicitly; copies are independent; topic block propagation uses the same moderation case; guest retry capabilities use the agreed ticket/HMAC protocol; visible text is counted after shared extraction; only matching's right side is shuffled. Groups, questions and all other options preserve author order.

This reconciliation found no additional product question requiring an answer before the first increment. Remaining technical work is listed below; its completion must be supported by implementation checks, not further approval of already-agreed behavior.

## Completed first increment

1. Merge the [25-model fragment](proposals/learning-models.prisma) and [User inverse relations](proposals/user-relations.prisma.fragment) into `backend/prisma/schema.prisma`.
2. Create one new additive migration under `backend/prisma/migrations/` from the reviewed [forward SQL](proposals/forward.sql), preserving SQL-managed compound foreign keys, deferred ordering constraints, checks and partial indexes. Do not edit existing migrations. No existing User columns or backfill are required.
3. Generate Prisma Client and verify the migration against an isolated baseline built from project migration history. Treat the merged single-choice flow as an intermediate release; account-deletion and cleanup integration remain release gates.
4. Add the following exact backend packages and update `pnpm-lock.yaml`. Implement the Learning domain/application foundation and GraphQL/session adapters through the existing architecture, beginning with the standalone single-choice flow.

| Package                           | Placement                                | Purpose                                   |
| --------------------------------- | ---------------------------------------- | ----------------------------------------- |
| `@nestjs/graphql@13.4.5`          | backend dependency                       | Code-first Nest GraphQL transport         |
| `@nestjs/apollo@13.4.5`           | backend dependency                       | Nest Apollo driver                        |
| `@apollo/server@5.5.1`            | backend dependency                       | GraphQL execution                         |
| `@as-integrations/express5@1.1.2` | backend dependency                       | Existing Express 5 integration            |
| `graphql@16.14.2`                 | backend dependency                       | Compatible GraphQL runtime                |
| `zod@4.4.3`                       | backend dependency                       | Decode unknown versioned content payloads |
| `@types/express@5.0.6`            | replace backend dev dependency `4.17.17` | Align types with existing Express `5.2.1` |

All listed packages declare MIT in registry metadata checked on 2026-10-13. Direct peers match the repository's Nest 11/Express 5 family; Apollo and the Express integration require Node >=20. This is metadata evidence, not proof of a successful install/build. Justification, alternatives and bundle implications are in the [dependency proposal](SCHEMA-AND-DEPENDENCIES-learning.md#backend-runtime). DataLoader is not part of this initial installation; add it only for a demonstrated resolver query path.

Approval of this change set covers repository schema/migration files, these dependency edits and isolated validation. Applying migrations to an application database, running the administrator seed, deployment and storage/CI infrastructure changes require their own scoped authorization. The [empty-only reversal](proposals/rollback-empty-only.sql) must never be used to remove populated Learning data.

## Frontend package preparation

The exact proposed code-generation and Tiptap versions remain in the [dependency proposal](SCHEMA-AND-DEPENDENCIES-learning.md#frontend-generation-and-transport). They are scheduled for the frontend increment, rather than installed during the backend foundation. Use existing fetch/session handling and TanStack Query; load Tiptap only in author routes. There is no Apollo Client or second cache in the proposed set.

A verified environment mismatch must be resolved before installing the proposed Codegen CLI: local Node is `22.12.0`, but CLI `7.4.5` depends on `listr2 ^10.2.1` and `@inquirer/prompts ^8.3.2`, whose checked versions require at least Node `22.13.0` on the Node 22 line. The CLI's own `node >=16` declaration is insufficient evidence of compatibility. See [listr2 metadata](https://registry.npmjs.org/listr2/10.2.1) and [prompts metadata](https://registry.npmjs.org/@inquirer%2fprompts/8.3.2).

Recommendation: use an approved supported Node 22 patch satisfying the resolved dependency graph, then validate the actual lockfile/install and code generation. Do not suppress engine checks or silently change the user's runtime/CI. Dockerfiles currently use the floating `node:22-alpine` tag, which does not establish the local or CI patch version. Frontend installation/environment changes are outside the first backend change set.

## Implementation update (2026-11-10)

The backend now exposes guest/authenticated opening-ticket issuance and `openLearningTest`. Tickets use a versioned HMAC key ring from `LEARNING_OPERATION_SIGNING_KEYS` and `LEARNING_OPERATION_ACTIVE_KEY_VERSION`; production bootstrap validates both. The ticket issuance and open operations use GraphQL-aware throttling (10 ticket requests and 30 open requests per minute): authenticated requests are keyed by user ID, while guests use `x-real-ip` forwarded by the same-origin Next BFF. The trusted ingress must overwrite client-supplied `x-real-ip`, and production networking must preserve that trust boundary. Invalid forwarded values fall back to the backend socket address. Existing authenticated author operations retain their explicit JWT guards.

Opening locks the test lineage and test in the same order used by authoring mutations, rechecks publication, current visibility and active moderation restrictions, and rejects direct access to topic-embedded tests. The transaction binds one immutable test version, opening capability hash for guests, and minimal 12-hour receipt; opening binding expires after 24 hours. A same-ticket retry returns the pinned content and same capability without incrementing views again. Expired tickets cannot create a new opening. Known crawler user agents and the owner's author preview do not increment the page-open counter. The GraphQL player response is projected through the existing answer-key-free allowlist.

The GraphQL transport and ticket/security unit tests pass. The opening PostgreSQL integration suite passed against a temporary local PostgreSQL 15 container using generated isolated schemas. It covers same-ticket and concurrent replay, view counting, prefetch exclusion, owner preview, access denials, answer-key exclusion and expired-ticket behavior. No application database or migration was used for this slice.

## Remaining engineering work

| Area | Current state and remaining work | Evidence / gate |
| --- | --- | --- |
| Standalone single-choice flow | Implemented: author create/save/read, publish/visibility, ticketed open, whole-test submit, and result read. | PR #44 CI passed. Manual browser QA passed the exercised flow. Browser expiry boundaries remain NOT TESTED. |
| GraphQL and session boundary | Implemented for current operations, including same-origin frontend proxy, CSRF/session integration, ticket replay behavior, and request throttling. | Current CI and integration checks passed. Recheck these guarantees as operations are added; retain the trusted-ingress requirement for guest IP rate limiting. |
| Question types and authoring | `SINGLE_CHOICE` and `TEXT` are merged. Multiple-choice PRs #48/#49 and GAPS PRs #50/#52 are open and unmerged; matching and remaining shared authoring flows remain. | Add per-type schema, publication, scoring, projection, and browser evidence from the question contract. |
| Topics, copying, and media | Prisma schema foundations exist. Topic pages/material editor, composition, independent copy operations, protected media upload/read/cleanup, and atomic topic publication are not implemented. | Implement against AC-01–08 and AC-15; test races, permission boundaries, copy survival, and media authorization. |
| Moderation and deletion | Data-model foundations and some resource-access checks exist; role assignment/revocation operations, moderation APIs/UI, deletion workflows, account-deletion integration, and retention cleanup remain. | Role matrix, stale privilege, block/unblock, topic keep/delete, account deletion, and cleanup integration evidence are required. |
| Discovery and view counts | Standalone test page-open counting exists. Paginated test/topic catalogs, owner libraries, search/filter/sort, and topic counters remain. | Verify privacy in lists/counts, pagination stability, and retry/bot/preview counting rules. |
| Release verification | CI green is evidence for the merged slice, not the complete v1. No Learning-specific Playwright scenario exists yet. Known manual-QA gaps include expiry boundaries and same-document browser Back behavior; editor cannot report published-version metadata after reload. | Add Learning browser coverage, close all v1 acceptance scenarios, and distinguish PASS, FAIL, and NOT TESTED. Integrate account deletion and retention before release. |

Remaining numerical defensive limits in schema-proposal section 14 are engineering proposals, not additional product features. Verify them against the largest valid payload before adopting them: visible grapheme count is not a UTF-8 byte bound, so maximum combining sequences/escaping may hit a separate request-size limit first. Never silently truncate or claim every valid answer snapshot fits an unmeasured transport budget.

## Evidence and first usable outcome

PR [#44](https://github.com/VitrikushIhor/dash-stack/pull/44) was merged into `dev` at `578b28ca` on 2026-12-05. Its required CI checks passed, including backend/frontend builds, lint, tests, integration, Docker builds, security audit, SonarCloud, and Vocabulary Browser E2E. The Gemini manual report passed the exercised first vertical flow but marked expiry-boundary scenarios NOT TESTED. The [PostgreSQL report](proposals/POSTGRES-VERIFICATION.md) remains historical evidence for earlier isolated checks, not new verification from this handoff update.

The Learning backend implements standalone single-choice authoring, publication, visibility, opening, submission, and result reads. Topic/media/moderation schema artifacts are foundations only. Topic workflows, other question types, account-deletion integration, retention cleanup, full release verification, and deployment remain incomplete.

The first usable outcome has been delivered: create a standalone single-choice test, explicitly save and publish it, open it as a learner, submit the whole test and receive its result. Next, add the remaining question types, topics/copies/images, platform moderation, and complete lifecycle integrations under the same invariants. The complete v1 still includes those later increments.

## Review corrections (2026-11-11)

GraphQL uses the production CSRF guard and transport-aware domain/HTTP/Prisma/unexpected-error filters; unexpected error details and stack traces are not returned. The Learning module explicitly constructs the opening repository with its ticket adapter. Opening checks the target test lineage restriction, while the root lineage remains the concurrency lock.

Publication now requires a signed publication ticket bound to the owner, test and expected draft revision. Visibility changes require a signed visibility ticket bound to owner, test, target visibility and expected access revision. Obtain them through `issueLearningTestPublicationTicket` and `issueLearningTestVisibilityTicket`; repeat the original mutation with the same ticket after an uncertain response. `learningTestDraft.accessRevision` supplies the editor's concurrency token. A retry returns its original receipt without reapplying a visibility change; the returned revision describes that original operation, so reload the draft before a subsequent edit. Both operations check current access before replay, retain minimal receipts for 12 hours and reject expired admission without a receipt. No database schema changes are required.

Signing-key validation is composed at application bootstrap rather than imported by the common auth validator. Publication score limits are computed in domain scoring; receipt parsing is separate from content persistence mapping. Regression coverage includes module DI, GraphQL global security/error handling, independent throttling, copy restrictions, concurrent publication replay and stale visibility changes.

## Submission and result read update (2026-11-11)

`issueLearningTestSubmissionTicket` binds the opening ID and the canonically ordered whole-answer snapshot to a signed ticket. `submitLearningTest` validates the opening capability for guests or the current user for authenticated learners, rechecks current test access and restrictions under locks, evaluates the pinned published version, and atomically stores one completed attempt and a minimal receipt. The same ticket replays its original result; a different submit operation for that opening conflicts. No answers or attempt are saved before successful submission. Guest results have a separate page-held capability and a fixed 24-hour expiry; authenticated results expire after three days. The POST-only `learningTestResult` mutation keeps the guest capability out of URL query strings and checks current access and the result principal on every read, and `latestLearningTestResult` is available only to an authenticated learner.

Unit and GraphQL transport tests pass. The new submission PostgreSQL suite passed against an isolated local PostgreSQL 15 database and covers replay, concurrent submit, changed answers, revocation, capabilities, and expiry. The reader enforces expiry at query time; a scheduled retention cleanup and account-deletion erasure are still required before release. The frontend first complete flow is implemented below; expiry-boundary browser scenarios remain untested.

## Frontend first-scenario update (2026-11-11)

The frontend now contains the standalone single-choice authoring and learner path. Routes are `/learning/tests`, `/learning/tests/new`, `/learning/tests/[testId]/edit`, `/learning/tests/[testId]`, and `/learning/results/[attemptId]`. The same-origin `/api/learning/graphql` route sends requests to backend `/graphql`, reuses the server-side HttpOnly-cookie session refresh, and preserves GraphQL errors returned with HTTP 200. It refreshes only for the standard auth-guard `UNAUTHORIZED` error; domain errors for expired openings/results are passed through.

The editor explicitly creates, saves, publishes and changes visibility. It serializes text fields only as schemaVersion 1 paragraph documents, tracks revisions and local dirty state, preserves the submitted save snapshot, retains local input on conflicts, and reuses the same publication/visibility ticket after an uncertain result. The player opens only after mounting, keeps opening/submission tickets, capabilities and answers in page memory, submits the complete answer snapshot and retries with the same submission ticket. Authenticated results are read through the POST mutation; guest results remain inline in the current page. The player projection is validated with Zod and does not include answer keys before submission.

Frontend type-check, lint, FSD, formatting, Learning unit/proxy/player tests, and production build pass. Lint reports two existing warnings in `shared/ui/image-upload.tsx` and `shared/ui/kanban.tsx`. A real browser-to-backend scenario was not run: the configured local backend/frontend endpoints were not listening, and no isolated authenticated test account was available. The route and player tests use fixtures only for frontend behavior; they do not claim backend integration evidence.

Two response-contract limits remain visible in the UI. `learningTestDraft` does not return the current visibility, so the editor offers an explicit target action without claiming which value is currently active. `learningTestResult` does not return the test ID, so the result route carries an optional `testId` query parameter when reached from the test page; a directly opened expired result URL without that parameter cannot link back to its test. Scheduled retention cleanup, account-deletion erasure, browser-to-backend verification and deployment remain incomplete; this frontend increment does not make the Learning module production-ready.

## Frontend review corrections (2026-11-11)

The GraphQL boundary recognizes the actual auth-guard message, refreshes before dispatch when only a refresh cookie remains, and never replays a response with partial successful data. Opening requests retain crawler/prefetch headers. Draft/result queries are scoped to the current user; editor refetches do not remount or replace unsaved input. Player state is scoped to the test and principal, submission locks before ticket issuance, and submission/result mutations are removed from the cache after unmount. Explicit retries retain their original ticket and snapshot. Permission-denied mutations hide protected content while preserving eligible local input.

Shared Select, RadioGroup, Button and AlertDialog components replace native controls and duplicated styles. Question editing has its own component, group updates use functional state setters, and the app routes compose the Learning view. The middleware protects authoring/result routes while keeping test opening public. Regression coverage includes refetch preservation, save snapshots, concurrent submit clicks, Strict Mode opening, principal/route changes, navigation confirmation and guest mutation-cache disposal. The complete frontend suite passed with 220 files and 961 tests; validation and production build passed. A browser check using mocked API responses exercised author save/publication and guest submit/retake, with no JavaScript errors or mobile horizontal overflow. It does not replace browser-to-backend verification.

Navigation confirmation covers in-app links and explicit Learning actions; reload/close use the browser unload prompt. Same-document browser history traversal remains an App Router limitation: `popstate` cannot cancel navigation, and no history-stack interception or additional navigation-blocker dependency has been introduced. This behavior needs a separate navigation decision before claiming every leave path is guarded.

## Frontend structure and loading states (2026-11-11)

Learning UI components delegate data fetching and actions to dedicated hooks. Draft/result queries and the API facade live in `api`; editor draft state, save/publication actions, opening/submission lifecycle and page controllers live in `model`. Document schemas, content helpers and publication validation are separate modules. Page-owned logic remains inside the Learning view slice without adding speculative shared abstractions.

Create, editor, player and result routes have accessible skeletons, route loading fallbacks and an error boundary. Pages use the existing shared `ErrorFallback` directly for loading/access failures; mutation buttons expose pending state. Initial loading does not mount editable fields, and editor refetches preserve the existing form. Synchronous guards prevent duplicate actions before React renders the pending state; uncertain publication and visibility retries retain their original operation.

The complete frontend suite passed with 222 files and 968 tests, including loading states, duplicate create clicks, navigation after unmount and original-ticket retries. These checks use frontend fixtures and do not replace browser-to-backend verification.

## Generated GraphQL contracts (2026-11-11)

[ADR-0011](../../adr/0011-learning-graphql-codegen.md) records the tooling decision and dependency scope. Readable operations live in `frontend/src/entities/learning/api/graphql/operations` ([ADR-0012](../../adr/0012-learning-frontend-fsd-decomposition.md)); generated typed strings and operation types live in `frontend/src/entities/learning/api/graphql/generated/graphql.ts`. The fetch transport validates the envelope and complete operation data without an unchecked result-field argument. LearningJSON remains unknown until validated with Zod. The proxy, timeout, cookie refresh and mutation replay policies remain in force.

Run `pnpm --filter frontend graphql:generate` after changing Learning resolvers, DTOs or operation documents. It exports `backend/schema/learning.graphql` from actual Nest metadata without starting application services, then regenerates the frontend contracts. Commit both artifacts. Run `pnpm --filter frontend graphql:check` to detect stale artifacts without writing changes; frontend `validate` includes it. The backend schema contract test checks the artifact against the actual resolver metadata.

Transport regressions cover validated success, invalid envelopes/data, HTTP authentication errors, partial GraphQL failure and uncertain network outcomes without automatic mutation replay. A compiler check also rejected missing/wrong variables and a mismatched response schema. Dependency audit reports no advisories through the added Codegen paths; existing advisories elsewhere in the workspace remain outside this change.

Validation passed: 223 frontend test files / 976 tests, 23 backend GraphQL/schema integration tests, frontend validation (including artifact drift checking), backend type-check/scoped lint, and both production builds. The schema integration test invokes the real offline check command and verifies it does not modify the artifact. Existing shared-UI lint warnings and unused-export notices, including generated type exports, remain visible.

## Frontend interaction pattern alignment (2026-11-11)

TanStack mutation definitions now live in `api/mutations`; model hooks coordinate state, navigation, original-ticket replay and page lifetime. Publication/visibility adapters report newly issued tickets immediately so uncertain failures retain the exact original operation. Submission ticket issuance also uses an API mutation hook; the model locks synchronously before dispatch and keeps the original answer snapshot for retries. All these mutations keep retry disabled and gcTime zero.

Explicit actions, destructive local edits and leave warnings use the shared `UrlConfirmDialog`. The `learning-confirm` parameter records only the action kind. Pending descriptions, selected local objects and callbacks remain in page memory; an external query parameter cannot reconstruct or execute a mutation. Confirmation uses an explicit `onConfirm` handler, consumes the action once and clears the URL before running it. It does not run after page unmount. Group/question removal resolves stable IDs when applied. The existing same-document browser Back navigation limitation remains; a URL-backed modal does not implement a navigation blocker.

Sonner reports completed authoring actions and action failures. Inline conflict/access/retry context and publication validation remain visible where the user needs to take another action; initial-load failures use `ErrorFallback` rather than an ephemeral toast. The redundant `LearningPageError` component and Promise<boolean> confirmation API were removed. Regression tests cover URL action state, cancel, forged URLs, unmount, toast feedback, and unchanged replay/dirty-state behavior.

Submission access denial during ticket issuance now hides protected questions as well as reporting the action failure. Ticket and final-submission mutation state both reset for a new attempt. Final verification passed: 224 frontend test files / 981 tests, type-check, lint, FSD, formatting, artifact checks and production build. Existing warnings outside Learning remain.

## Manual QA follow-up (2026-12-04)

The Gemini browser report covered the first vertical flow against a local backend and PostgreSQL and marked the exercised scenarios PASS, with expiry cases explicitly NOT TESTED. Follow-up changes clear a pending submission retry after access is revoked, keep the visibility Select controlled from its initial render, show a waiting-for-connection state when TanStack Query pauses submission offline, and recompute publication issues as the draft changes. The player now offers a confirmed Clear answers action that keeps the current opening; the author can correct an invalid draft and see its publication issues update without saving first. Expiry test fixtures now use future-relative timestamps.

The editor still cannot identify whether a published version exists after reload: `learningTestDraft` does not expose publication metadata. Showing that status truthfully requires a GraphQL contract extension; no database schema change was made in this follow-up. The manual report also did not exercise expiry boundaries. Same-document browser Back remains a known navigation limitation.

After these fixes, all 224 frontend test files passed (986 tests). Frontend `validate` and the production build passed. Existing ESLint warnings in shared UI and Knip unused-export notices remain outside this Learning follow-up.

## Review follow-up: editor safety and draft request budget (2026-12-05)

The editor locks its fields and displays a pending status while a confirmed latest-draft reload is running, so the response cannot overwrite edits made during that request. Removing a titled group now requires confirmation even when it contains no questions or shared text. Editor navigation confirmation covers in-flight and unresolved publish/visibility operations and explains that leaving discards the retry ticket. Save and publication callbacks check the editor page lifetime before updating UI or showing feedback.

The agreed full draft-save request ceiling is 10 MiB (10,485,760 bytes), including the serialized GraphQL envelope and fields. The Learning GraphQL proxy route and backend `/api/graphql` JSON parser use this ceiling. Other proxy JSON routes remain at 5 MiB, and form/upload limits are unchanged. This transport ceiling is separate from per-document and answer-submit limits.

Verification after the review fixes: all 224 frontend test files passed (993 tests), frontend `validate` and production build passed, backend type-check and build passed, scoped ESLint passed, and `git diff --check` passed. Full backend tests were not rerun for this follow-up. Existing shared-UI lint warnings and Knip unused-export notices remain.
