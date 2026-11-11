# Learning — implementation handoff

Updated: 2026-11-11. Status: first schema/dependency increment is implemented and verified against an isolated PostgreSQL database; learner opening transport and persistence are implemented, with PostgreSQL integration verification completed. No application database was used.

## Product baseline

The [feature specification](FEATURE-SPEC-learning.md) is the product source of truth. The [question contract](QUESTION-CONTRACTS-learning.md) defines scoring and answer shapes; the [state contract](STATE-AND-ACCESS-learning.md) defines access and lifecycle. The [ADR](../../adr/0010-learning-tests-and-topics.md) describes architecture, and the [implementation plan](IMPLEMENTATION-PLAN-learning.md) defines delivery order.

The latest decisions are recorded: attempts are created only on whole-test submission; no answers are persisted before submission; author drafts save explicitly; copies are independent; topic block propagation uses the same moderation case; guest retry capabilities use the agreed ticket/HMAC protocol; visible text is counted after shared extraction; only matching's right side is shuffled. Groups, questions and all other options preserve author order.

This reconciliation found no additional product question requiring an answer before the first increment. Remaining technical work is listed below; its completion must be supported by implementation checks, not further approval of already-agreed behavior.

## Completed first increment

1. Merge the [25-model fragment](proposals/learning-models.prisma) and [User inverse relations](proposals/user-relations.prisma.fragment) into `backend/prisma/schema.prisma`.
2. Create one new additive migration under `backend/prisma/migrations/` from the reviewed [forward SQL](proposals/forward.sql), preserving SQL-managed compound foreign keys, deferred ordering constraints, checks and partial indexes. Do not edit existing migrations. No existing User columns or backfill are required.
3. Generate Prisma Client and verify the migration against an isolated baseline built from project migration history. Keep the module unavailable to users until its authorization, account-deletion and cleanup paths are integrated.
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

The backend now exposes guest/authenticated opening-ticket issuance and `openLearningTest`. Tickets use a versioned HMAC key ring from `LEARNING_OPERATION_SIGNING_KEYS` and `LEARNING_OPERATION_ACTIVE_KEY_VERSION`; production bootstrap validates both. The ticket issuance and open operations use GraphQL-aware throttling (10 ticket requests and 30 open requests per minute per request tracker). Existing authenticated author operations retain their explicit JWT guards.

Opening locks the test lineage and test in the same order used by authoring mutations, rechecks publication, current visibility and active moderation restrictions, and rejects direct access to topic-embedded tests. The transaction binds one immutable test version, opening capability hash for guests, and minimal 12-hour receipt; opening binding expires after 24 hours. A same-ticket retry returns the pinned content and same capability without incrementing views again. Expired tickets cannot create a new opening. Known crawler user agents and the owner's author preview do not increment the page-open counter. The GraphQL player response is projected through the existing answer-key-free allowlist.

The GraphQL transport and ticket/security unit tests pass. The opening PostgreSQL integration suite passed against a temporary local PostgreSQL 15 container using generated isolated schemas. It covers same-ticket and concurrent replay, view counting, prefetch exclusion, owner preview, access denials, answer-key exclusion and expired-ticket behavior. No application database or migration was used for this slice.

## Remaining engineering work

| Area                    | Work to complete within implementation                                                                 | Required evidence                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Persistence             | Preserve SQL-only constraints; integrate account deletion before enabling Learning writes              | Migration-history baseline, schema/client checks, isolated PostgreSQL constraints and rollback  |
| Question/documents      | Typed bounded schemas, approved text extraction and scoring, allowlisted player projections            | Unit cases for Unicode, invalid IDs, limits, incomplete drafts and answer-key exclusion         |
| GraphQL/session         | Same-origin adapter, explicit auth/error mapping, CSRF, per-operation authorization and request limits | Guest/auth/session-expiry tests and existing REST regressions                                   |
| Opening/submit          | Atomic opening/receipt and attempt/receipt writes, HMAC derivation, expiry and key rotation            | Lost-response replay, changed-payload conflict, concurrent submits and deadline boundaries      |
| Authoring/publication   | Explicit save, revision conflicts and coherent immutable publication                                   | Save/publish races and first browser author-to-result flow                                      |
| Views                   | Per-opening operation identity, atomic retry deduplication, preview/prefetch/bot exclusions            | Reload counts again; same-opening retry counts once; topic/exercise counters remain independent |
| Topics/media/moderation | Independent copies/references, protected delivery and coordinated block/delete/cleanup                 | Concurrent copy/block/cleanup, retained copies, role freshness and no staff draft access        |

Remaining numerical defensive limits in schema-proposal section 14 are engineering proposals, not additional product features. Verify them against the largest valid payload before adopting them: visible grapheme count is not a UTF-8 byte bound, so maximum combining sequences/escaping may hit a separate request-size limit first. Never silently truncate or claim every valid answer snapshot fits an unmeasured transport budget.

## Evidence and first usable outcome

The [PostgreSQL report](proposals/POSTGRES-VERIFICATION.md) records earlier isolated checks and their limits. It is historical evidence, not a new run from this documentation reconciliation. Current SQL/model artifacts were not modified in this pass. The Learning backend now implements authoring, publication, visibility, opening, single-choice submission, and result reads. Browser flows, account-deletion integration, retention cleanup, and deployment remain incomplete.

The first usable outcome remains: create a standalone single-choice test, explicitly save and publish it, open it as a learner, submit the whole test and receive its result. Then add remaining question types, topics/copies/images and platform moderation under the same invariants. The complete v1 still includes those later increments.

## Review corrections (2026-11-11)

GraphQL uses the production CSRF guard and transport-aware domain/HTTP/Prisma/unexpected-error filters; unexpected error details and stack traces are not returned. The Learning module explicitly constructs the opening repository with its ticket adapter. Opening checks the target test lineage restriction, while the root lineage remains the concurrency lock.

Publication now requires a signed publication ticket bound to the owner, test and expected draft revision. Visibility changes require a signed visibility ticket bound to owner, test, target visibility and expected access revision. Obtain them through `issueLearningTestPublicationTicket` and `issueLearningTestVisibilityTicket`; repeat the original mutation with the same ticket after an uncertain response. `learningTestDraft.accessRevision` supplies the editor's concurrency token. A retry returns its original receipt without reapplying a visibility change; the returned revision describes that original operation, so reload the draft before a subsequent edit. Both operations check current access before replay, retain minimal receipts for 12 hours and reject expired admission without a receipt. No database schema changes are required.

Signing-key validation is composed at application bootstrap rather than imported by the common auth validator. Publication score limits are computed in domain scoring; receipt parsing is separate from content persistence mapping. Regression coverage includes module DI, GraphQL global security/error handling, independent throttling, copy restrictions, concurrent publication replay and stale visibility changes.

## Submission and result read update (2026-11-11)

`issueLearningTestSubmissionTicket` binds the opening ID and the canonically ordered whole-answer snapshot to a signed ticket. `submitLearningTest` validates the opening capability for guests or the current user for authenticated learners, rechecks current test access and restrictions under locks, evaluates the pinned published version, and atomically stores one completed attempt and a minimal receipt. The same ticket replays its original result; a different submit operation for that opening conflicts. No answers or attempt are saved before successful submission. Guest results have a separate page-held capability and a fixed 24-hour expiry; authenticated results expire after three days. The POST-only `learningTestResult` mutation keeps the guest capability out of URL query strings and checks current access and the result principal on every read, and `latestLearningTestResult` is available only to an authenticated learner.

Unit and GraphQL transport tests pass. The new submission PostgreSQL suite passed against an isolated local PostgreSQL 15 database and covers replay, concurrent submit, changed answers, revocation, capabilities, and expiry. The reader enforces expiry at query time; a scheduled retention cleanup and account-deletion erasure are still required before release. The frontend first complete flow has not started.
