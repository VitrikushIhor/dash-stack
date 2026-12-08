# Learning Tests and Topics — Implementation Plan

- Created: 2026-10-07
- Updated: 2026-12-08
- Status: Standalone single-choice test flow implemented and merged in PR #44; remaining v1 scope is in progress
- Product baseline: [Feature specification](FEATURE-SPEC-learning.md)
- Architecture proposal: [ADR-0010](../../adr/0010-learning-tests-and-topics.md)
- Question contract proposal: [Five types, answers and results](QUESTION-CONTRACTS-learning.md)
- Lifecycle contract proposal: [State and access matrix](STATE-AND-ACCESS-learning.md)

## Approach and scope

Deliver the agreed module in complete, testable increments. First finalize contracts and approval-dependent changes, then integrate GraphQL/session boundaries, implement a complete standalone test flow, extend the builder, and add topics/copies/media and moderation. Publication, independent retention, and authorization invariants apply from the first relevant increment; they are not postponed as cleanup work.

In: every v1 requirement in the specification, including images, all question types, platform roles, and deletion choices. Out: courses, organizations, personal history/progress UI, audio, AI, REST migration, and a configurable role builder. An intermediate working slice is not completion of v1.

The [implementation handoff](IMPLEMENTATION-HANDOFF-learning.md) defines the exact first backend/schema approval scope, deferred frontend environment prerequisite and remaining engineering checks.

## Current implementation notes

- Status snapshot (2026-12-08): PRs #48–94 are open; PRs #44–47 are merged. PR #94 is stacked on #93 and restores published exercises pending removal to the editable topic draft. Open and draft PRs are review branches, not landed functionality.
- PR #64 remains a draft for owner review after independent review and QA. Its current revision adds access-loss redaction, unsaved browser-back protection, exercise edit/removal, formatted paste handling, empty-page pagination recovery, and topic-aware test-editor actions. Independent review found no blockers or warnings. Antigravity `agy` passes 11 focused frontend files (58 tests), the draft-reader use-case (5 tests), and GraphQL integration (33 tests). Chromium QA covered dirty/clean navigation, embedded editor controls, stale removal, access recovery, clipboard and pagination. The serial frontend suite passes (1,047 tests / 235 files), both package type-checks, backend/frontend lint (two pre-existing warnings in shared image-upload/kanban), FSD, formatting, GraphQL contract checks, and isolated PostgreSQL draft-reader tests (9 tests). The production build passes. Exercise order controls are in draft PR #93; reordering repository integration is authored but awaits a configured PostgreSQL test service.
- Topic exercise ordering backend persistence is in draft PR #92, stacked on PR #64. The optional `exerciseOrder` argument validates unique IDs and the 50-exercise limit at the use-case boundary, then checks exact current membership under the topic lock and updates positions in the same transaction/revision as saved materials. Backend validation passes (212 suites / 1,461 tests), Nest build, ESLint, Prettier, GraphQL SDL check, and AGY focused unit tests (17/17) plus GraphQL integration (34/34) pass; two independent reviews found no blockers. PostgreSQL reorder integration cases are authored but NOT RUN because `LEARNING_TEST_DATABASE_URL` is unset and Docker is unavailable. Draft PR #93 adds keyboard accessible up/down controls, order-aware dirty state, and sends the complete active order through the GraphQL save mutation. Focused frontend tests pass (21/21), type-check, FSD, targeted ESLint, full frontend validation, and production build pass; AGY QA of the final revision is pending. Two independent reviews found no blockers; the API serialization test was added from their suggestion. No migration or dependency was added. The topic player still supports only SINGLE_CHOICE, and protected image delivery plus the remaining question types are incomplete.
- The PostgreSQL draft-reader suite now verifies that an owned embedded test draft returns its parent `topicId`; it passed against the authorized isolated `learning-v1-qa-db` using a temporary schema. This does not replace the broader PostgreSQL integration gate for all Learning repositories.
- Draft PR #94 adds a restore action for published exercises pending removal. It appends the exercise to the draft under the owner/topic/test locks, checks the current revision and still-published membership, enforces the 50-exercise limit and active topic/test restrictions, and records a short-lived idempotency receipt. The current publication remains unchanged. Backend unit suite (213 suites / 1,467 tests), GraphQL integration (35 tests), type-check, lint, formatting, build and SDL check pass. Frontend focused tests (23/23), full validation and production build pass. AGY frontend QA passes 3 files / 23 tests; AGY backend QA passes 2 unit suites / 12 tests and GraphQL integration / 35 tests. Two independent reviewers found no blockers or warnings, and the PostgreSQL test covers appending after another active exercise. AGY first had to retry outside its sandbox because pnpm identity verification stalled; test execution then succeeded. PostgreSQL restore integration is authored but NOT RUN because `LEARNING_TEST_DATABASE_URL` is unset and Docker is unavailable. No database migration or dependency was added. The topic player currently supports only `SINGLE_CHOICE`; other question types and protected image delivery remain incomplete.

- The single-choice backend and frontend vertical flow is merged to `dev`.
- The TEXT backend increment is in progress on `feat/learning-text-answer`: draft parsing/persistence, publication validation, player projection, whole-test submission, scoring and result persistence support the approved `configuration: {}` / `solution: { acceptedAnswers: string[] }` shape. Unit tests, TypeScript and ESLint pass. PostgreSQL integration verification remains pending because `LEARNING_TEST_DATABASE_URL` is not configured in this checkout.
- The Multiple Choice backend increment is in progress on `feat/learning-multiple-choice` (PR #48); fixture duplication was reduced after SonarCloud's duplication gate failed on an earlier commit. SonarCloud passes on the updated PR head.
- The TEXT frontend increment is in progress on `feat/learning-text-answer-frontend` (PR #47), based on the TEXT backend PR. The Multiple Choice frontend increment is in progress on `feat/learning-multiple-choice-frontend` (PR #49), based on the TEXT frontend and Multiple Choice backend PRs.
- The GAPS backend increment is open as PR #50 on `feat/learning-gaps-backend`, based on the Multiple Choice backend branch. It adds draft validation/persistence, publication checks, a solution-free player projection, typed/select gap evaluation, and stored result snapshots. Backend type-check, ESLint, the full unit suite (186 suites / 1334 tests), the GraphQL integration suite (22 tests), and independent code review/QA pass; SonarCloud passes. PostgreSQL integration and browser verification remain pending.
- The Matching backend increment is in progress on `feat/learning-matching-backend`, based on the GAPS backend branch. It adds draft/publication/answer validation, per-left scoring and result snapshots, plus a versioned matching-right shuffle keyed to the persisted opening seed. Opening retries use the same pinned shuffle version; the submitted player presentation is stored and strictly parsed back for retries/results, preserving the exact submitted order. Backend type-check, ESLint, Prettier, build, and the full unit suite (191 suites / 1352 tests) pass; GraphQL integration (25 tests), independent QA, and focused code review pass. PostgreSQL integration verification remains pending because `LEARNING_TEST_DATABASE_URL` is not configured in this checkout.
- The topic-draft backend foundation is in progress on `feat/learning-topic-draft-backend`, based on the Matching backend branch. It adds authenticated GraphQL create/read/save operations for an owner's private topic draft, strict draft validation, revision conflicts, owner/deleted/restriction checks, and PostgreSQL integration scenarios. Type-check, ESLint, the full unit suite (195 suites / 1368 tests), GraphQL operation integration (27 tests), SDL artifact generation/check, and independent code review/QA pass. PostgreSQL adapter integration remains NOT RUN because the isolated `LEARNING_TEST_DATABASE_URL` is unavailable. This increment is draft CRUD groundwork only: rich materials/formatting, images and protected media, exercise composition/copying, and topic publication remain outstanding.
- Rich topic materials validation is in progress on `feat/learning-rich-documents-backend`, based on the topic-draft backend branch. It adds the agreed structured text nodes (headings, paragraphs, bold/italic/underline, HTTP(S) links, lists, blockquotes, hard breaks), strict field allowlists, bounded nesting/size, and rendered-text grapheme counting. Type-check, ESLint, Prettier, SDL check, GraphQL integration (27 tests), and the full backend unit suite (196 suites / 1381 tests) pass. This does not add image nodes or media handling; protected upload/delivery and topic exercise composition/publication remain separate work.
- Protected topic-media backend is under review in PR #56 (`feat/learning-protected-media-backend`), based on the rich-materials branch. It adds the authenticated multipart upload path, decoded JPEG/PNG/WebP checks, orientation normalization and metadata stripping, private `files/learning` storage, owner-only no-store delivery, figure/caption validation, and transactionally synchronized topic-draft media references. The full backend unit suite (201 suites / 1410 tests), TypeScript, ESLint, formatting, and Nest build pass. PostgreSQL adapter/reference tests are NOT RUN because `LEARNING_TEST_DATABASE_URL` is unavailable. Guest/page-capability delivery, cleanup, topic publication/copies, and deployment routing verification remain outstanding.
- Reference-aware media cleanup is under review in PR #57 (`feat/learning-media-cleanup-backend`), based on PR #56. It claims only expired assets without media references, rechecks references under a fresh database snapshot after row locks, reserves bounded batch capacity for stale-claim retries, and deletes storage bytes before removing asset rows. Local checks pass (202 suites / 1414 tests, TypeScript, ESLint, Prettier, and Nest build); the dedicated PostgreSQL cleanup suite is NOT RUN because `LEARNING_TEST_DATABASE_URL` is unavailable. The hourly command must be scheduled by the deployment operator; no infrastructure schedule is added here.
- Standalone-test copying into an owned topic draft is under review in PR #58 (`feat/learning-topic-exercise-copy-backend`), based on PR #57. It copies the selected own draft or published snapshot, or another author's public published snapshot, as an independent unpublished topic test; each copy gets fresh group/question/option/gap/matching IDs with rewritten references. It appends to draft exercise order, enforces the 50-exercise topic limit under the topic lock, checks owner/restriction and selected source/destination revisions transactionally, preserves provenance, advances the topic revision and source-lineage tree revision, and supports idempotent retries. Backend type-check, full ESLint and Prettier checks, Nest build, GraphQL schema check, all 1,422 unit tests, and the 28-test GraphQL integration suite pass. Independent code review and QA found no blockers. SonarCloud initially flagged method complexity and duplicated selection code; the repository now uses smaller transaction steps and a shared Prisma selection, and the updated CI analysis is pending. PostgreSQL adapter integration is NOT RUN because `LEARNING_TEST_DATABASE_URL` is unavailable. Copying an exercise selected from a public topic publication remains a separate planned increment.
- TEXT and Multiple Choice frontend flows, GAPS and Matching authoring/learner UI, topics/copies/media, moderation, discovery and release verification remain outstanding. Backend-only question increments do not make those question types usable end to end.

These notes describe delivered or in-progress slices and do not mark a plan phase complete until its full exit evidence is met.

## Execution checklist

- [ ] 1. Finalize state transitions and typed contracts.
- [ ] 2. Present and obtain approval for schema, dependency, and any infrastructure changes.
- [ ] 3. Integrate GraphQL with the existing session and frontend transport boundaries.
- [ ] 4. Implement and verify a standalone test through draft, publication, attempt, and result.
- [ ] 5. Complete all question types and the authoring experience.
- [ ] 6. Implement independent copies, protected media, and atomic topic publication.
- [ ] 7. Implement platform roles, moderation, deletion, and retention workflows.
- [ ] 8. Complete discovery, view counting, and release verification.

## 1. Finalize state transitions and contracts

Apply the resolved O-09 source/removal choices, finish O-10 and define exact draft/publication/player/result schemas. Map each mutation to caller permissions, expected revisions, repeat behavior, current-access checks, and error codes. Define ownership versus current/draft composition and the visibility/deletion/blocking precedence table. Include new, never-published, pending-removal and detached exercises.

The question contract proposal supplies draft payloads, learner answer shapes, publication invariants, per-unit result fields and examples for all five kinds. The lifecycle contract adds ordinary/privileged access matrices, composition and attempt transitions, denial precedence, replay/concurrency rules and SA-01–29 verification scenarios. Never-published exercise keep/delete, own unpublished draft copying and metadata-only deletion of eligible blocked tests are confirmed. Finalize the remaining question/document/transport and lifecycle choices explicitly listed in those documents. These are partial phase-1 artifacts, not a completed phase or executable Learning validation.

Specify revision coordination for topic/exercise edits, submit-only attempt creation, frozen scoring, guest authorization, and the copy/block and reference/cleanup consistency protocols. Apply authenticated result retention (three days since submission) and guest page-only behavior with a 24-hour fixed opening-binding expiry. Implement the agreed signed-ticket/HMAC retry protocol and verify its admission, receipt, key-rotation and cleanup boundaries before implementing storage lifecycle. Identify moderation-specific gates without assuming access for an existing organization administrator.

Exit evidence: explicit invariants, input/output examples for every question type, state matrix, and a mapping from FR-LEARN-001–013 and AC-01–20 to planned checks. Record unresolved policy gates rather than inventing defaults.

## 2. Obtain approval for concrete changes

Review the [concrete Prisma/SQL proposal](proposals/README.md), including the separate SQL-managed constraints and empty-only reversal. Datamodel validation does not replace PostgreSQL execution and concurrency checks.

Prepare a reviewable Prisma/SQL proposal with relation ownership, deletion behavior, operation receipts, provenance, media uses, role assignments, audit and moderation records. Include database-enforced one-completed-attempt-per-opening, opening/principal binding and version/resource membership. No active-attempt row or uniqueness rule is introduced. Explain incremental migration, rollback, data/backfill impact, and generated-client changes.

Compare required GraphQL integration, generated client types, and rich-text editor packages. For every proposed dependency record purpose, existing/platform alternatives, client bundle impact, maintenance, license, and compatibility. Do not add Redis, queues, search infrastructure, or replace Prisma without a demonstrated need and separate authorization.

Exit gate: explicit user approval for migrations/schema changes, dependency additions/removals, and any necessary CI/infra modifications. Do not run destructive database scripts. Documentation approval does not grant these permissions.

## 3. Integrate GraphQL and session handling

Wire presentation adapters to the existing authentication/session behavior. Make GraphQL request context, CSRF, errors, origin handling and role checks explicit. Add the same-origin frontend GraphQL boundary with bounded upstream calls and safe refresh/retry behavior. Establish pagination, query-cost/depth limits, batching rules, operation logging/redaction, and error-to-client mapping.

Exit evidence: API tests for guest, authenticated, expired/revoked session, forbidden resource, infrastructure failure and repeated mutation; existing REST auth/CSRF behavior remains valid. No infrastructure failure is normalized to guest success.

## 4. Deliver the first complete standalone test flow

Start with single choice while retaining the designed question contract. Implement explicit owner draft saving, dirty-state/navigation warnings, conflict handling, validation, immutable publication, immediate visibility change, local-only learner inputs and submit-only completed-attempt creation. Implement the approved guest capability/session path. Return allowlisted player content and persist idempotent result replay. Author publication is a separate action over a saved draft; block it while dirty/saving/conflicted. Reject stale draft saves, retain tab-local edits and warn before loading the latest draft. Do not add automatic merge, force overwrite or persistent local recovery. No learner answer-save endpoint or active-attempt storage is introduced.

Exit evidence: unit evaluation/policy tests, PostgreSQL uniqueness/rollback/concurrency tests, and a browser flow from creation to guest/auth completion. Verify access revocation between load and submit, publication while an older attempt exists, repeat submission, and independent-tab submission and same-operation retry deduplication. Test exact three-day result expiry with an injected clock, no extension by reads/replay, no pre-submit attempt/answer writes, and guest non-restoration after page closure. This phase is an intermediate slice, not the v1 release.

Also verify guest reset on reload/leave/back navigation, a warning before sign-in with no transfer of answers, and the 24-hour fixed opening-binding boundary even if cleanup has not run. Retained server data must never become a closed-page recovery mechanism.

## 5. Complete the builder and evaluation types

Add multiple choice, text answers, mixed typed/select gaps and matching with accepted scoring. Add groups, shared text, formatting, explanations, duplication, reorder with keyboard alternatives, and preview. Preserve stable editor identifiers and remap them when duplicating. Handle invalid drafts without claiming saved/published success incorrectly.

Preserve author order for groups, questions, choice/selectable-gap options and matching's left side. Shuffle only matching's right side; verify that opening retries and submitted results retain the original presentation and that learner projections expose no pair-mapping hints.

Implement the pinned NFC/trim/lowercase/NFC normalizer for text questions and typed gaps, including canonical-equivalence and negative punctuation/spacing/accent cases. Preserve duplicate accepted answers during explicit draft saving but show publication errors until corrected. Enforce publication minima of two choice options, two matching pairs and one gap; test below-minimum drafts separately from publication rejection. Reject identical visible choices at publication while preserving drafts and permitting the same label across questions. Enforce agreed visible-text comparison and duplicate rejection independently within each matching side.

Exit evidence: behavior tests for scoring edge cases and type-specific player projection; browser checks for mixed gaps, matching, reorder, preview, conflict UX, and whole-test feedback. Author explanations must not leak through preview/player data to unauthorized users.

## 6. Deliver topics, copies, and protected media

Add Materials/Exercises pages and owner composition. Copy independently with durable provenance and media references, including the owner's incomplete unpublished draft. Publish materials, ordering and exercise versions atomically. Implement pending removal/private detachment for published exercises and explicit keep/delete for never-published removal, including publication races. Block direct publication/deletion of a currently published embedded test outside its authorized workflow.

Own published tests offer publication (default) or draft as source; another author's public source offers publication only. Add independent copying from public topic exercise pages into an owned destination topic. Verify selected source snapshot/membership and reject stale selection instead of substituting a newer publication or draft.

Use protected media delivery, authorization at attachment time, bounded/validated uploads and safe cleanup. Preserve required files after source/account deletion. Enforce the approved 5 MiB JPEG/PNG/WebP input limit and resource counts from specification section 8; enforce agreed dimensions, image insertion counts and full-request bounds before enabling upload. Keep uploaded bytes outside publication database transactions.

Exit evidence: AC-01–08 and AC-15; transaction rollback, original deletion, missing/invalid media, direct private-media requests, concurrent copy/cleanup and save/publication. Old attempts retain old content only while current authorization permits access.

## 7. Deliver roles, moderation, and deletion

Implement explicitly targeted, idempotent first-administrator assignment through seed after its account-selection/revocation safeguards are approved. Do not run a seed or promote an account as part of documentation work. Resolve later role assignment/revocation controls and last-admin protection before enabling privileged endpoints. Implement fixed role-to-permission checks and audit, including reasoned private-content review. Add impact preview, individual and lineage blocking, independent case unblocking, and administrator-only permanent deletion. Blocked owners cannot read, edit, preview, copy or publish content.

Implement topic deletion with keep/delete exercise choice and explicit notice about independent copies. Account deletion invalidates own resource access while preserving external copies/provenance/media as allowed by policy. Coordinate moderation, copy creation, role changes and cleanup; do not rely on source-account cascades.

Implement metadata-only owner deletion of eligible blocked tests without returning their content or clearing restrictions/evidence. Preserve the published-exercise deletion guard. Allow blocked-topic deletion with keep/delete choice without moderator approval or a new review. Kept exercises become private; add active topic case IDs to each kept exercise lineage before detachment, so lifting that case clears only its propagated targets and leaves independent test cases active. Test deletion racing with unblock and multiple active cases; neither deletion nor restriction lifting implicitly restores access through the other state.

Exit evidence: role matrix API tests, stale privilege/revocation checks, owner bypass attempts, private descendant redaction, block/copy race, independent block recovery, and both topic deletion choices including draft-only/pending-removal exercises. PostgreSQL and storage integration checks prove surviving copies remain intact. No moderation feature is assumed complete solely because its UI hides an action.

## 8. Complete discovery and release verification

Add paginated Tests/Topics catalogs and owner libraries without embedded duplicate cards. Implement agreed title/short-description search, optional English A1–C2/no-level filtering, and newest/most-views/title sorting with first-publication default ordering. Implement independent topic/test opening counters with agreed retry/exclusion rules; finalize bounded pagination and stable transport ordering. Ensure private, blocked and deleted resources do not leak through lists, totals, errors or media access. Reuse shared loading/error/empty states and keep public routes independent of organizations.

Run typecheck, lint, FSD checks, focused/full unit suites, database integration and critical real-browser scenarios. Check production builds separately. Assess bounded queries, moderation impact pagination, draft/submit payload limits and media cleanup eligibility under expected load. Verify migrations/rollback in an isolated environment only after approval.

Exit evidence: every v1 acceptance criterion has a result; unresolved security/data-lifecycle gates block release. Record NOT RUN and remaining failures honestly. Commit/push/deployment require their own applicable authorization.

## Verification matrix

| Level                   | Responsibility                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| Domain unit             | Question validation/scoring, access precedence, lifecycle transitions                                |
| Application unit        | Use-case authorization, orchestration, typed boundary mocks                                          |
| PostgreSQL integration  | FK/uniqueness invariants, transaction rollback, concurrency, receipts and lineage                    |
| GraphQL/API integration | Inputs, guest capabilities, roles, errors, key/private-content leakage                               |
| Storage integration     | Protected reads, copy survival, failed upload/cleanup, reference races                               |
| Browser/e2e             | Critical author/player flows, local-only answers, visibility, delete choices, moderator restrictions |
| Static/build            | Backend/frontend typecheck/lint, frontend FSD, formatting, production builds                         |
| Migration/release       | Approved incremental migration/rollback, operational readiness and separate release evidence         |

Typed tests use boundary ports/adapters, behavior-based assertions, AAA and `should_X_when_Y` naming. Do not weaken checks to make a phase pass. Avoid introducing tests that merely duplicate implementation details.

## Remaining engineering and approval gates

The specification's decision register is canonical. O-09 product choices are resolved. Authenticated three-day result retention and submit-only persistence, guest reset/sign-in behavior and 24-hour fixed opening-binding expiry, seed bootstrap, listed limits, removal choices and blocked-test/topic deletion rules are agreed. Product policy is agreed. The consolidated schema/dependency proposal section 14 now supplies concrete opening bindings, receipt enforcement, document/request budgets, protected media and moderation coordination for review; these engineering proposals require approval and future implementation evidence. Revisit the proposed ADR when resolving a policy changes the architecture.

## Current evidence

Implementation is delivered through reviewable stacked branches/PRs; an open PR is evidence for its increment, not proof of merged or release-ready v1. The protected-media and cleanup branches change no Prisma schema or migration and add no dependency. Their unit/static/build evidence does not replace the pending isolated PostgreSQL integration checks, capability-based learner delivery, private deployment-routing verification, cleanup scheduling, or full browser/release matrix. Record those as NOT RUN until they are exercised in an isolated environment.
