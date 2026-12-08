# Learning Tests and Topics — Implementation Plan

- Created: 2026-10-07
- Updated: 2026-12-08
- Status: Standalone SINGLE_CHOICE flow and TEXT authoring are merged in PRs #44, #46 and #47; remaining v1 scope is in progress
- Product baseline: [Feature specification](FEATURE-SPEC-learning.md)
- Architecture proposal: [ADR-0010](../../adr/0010-learning-tests-and-topics.md)
- Question contract proposal: [Five types, answers and results](QUESTION-CONTRACTS-learning.md)
- Lifecycle contract proposal: [State and access matrix](STATE-AND-ACCESS-learning.md)

## Approach and scope

Deliver the agreed module in complete, testable increments. First finalize contracts and approval-dependent changes, then integrate GraphQL/session boundaries, implement a complete standalone test flow, extend the builder, and add topics/copies/media and moderation. Publication, independent retention, and authorization invariants apply from the first relevant increment; they are not postponed as cleanup work.

In: every v1 requirement in the specification, including images, all question types, platform roles, and deletion choices. Out: courses, organizations, personal history/progress UI, audio, AI, REST migration, and a configurable role builder. An intermediate working slice is not completion of v1.

The [implementation handoff](IMPLEMENTATION-HANDOFF-learning.md) defines the exact first backend/schema approval scope, deferred frontend environment prerequisite and remaining engineering checks.

## Current implementation notes

- The single-choice backend and frontend vertical flow is merged to `dev`.
- TEXT backend PR #46 and frontend PR #47 are merged to `dev`; their backend PostgreSQL integration CI and focused Antigravity checks passed. No full live Learning browser-to-backend flow was run for those increments.
- MULTIPLE_CHOICE backend PR #48 (`feat/learning-multiple-choice`) is open against `dev`, not merged. Latest CI run `47849882706` completed successfully, including backend tests, PostgreSQL integration, lint, build and Docker build. Its Vocabulary Browser E2E job is not Learning-specific browser QA. The Security Audit workflow job reports success despite `pnpm audit` finding 102 existing dependency vulnerabilities (3 low, 46 moderate, 50 high, 3 critical); this increment adds no dependencies.
- MULTIPLE_CHOICE frontend replacement PR #89 is a draft stacked on #48; it contains only the frontend increment and the plan update. Original PR #49 is a draft with stale branch history. On #89, focused Antigravity QA passed 4 frontend files / 43 tests, frontend validation and production build passed, and two independent reviewers found no blockers. CodeRabbit reported two findings; independent verification found both non-reproducible in the implementation, tests, and PR #48 projection. No Learning-specific browser QA was run; shared rich formatting for multiple-choice choice labels remains outstanding.
- GAPS backend PR #50 (`feat/learning-gaps-backend`) adds draft validation/persistence, publication checks, solution-free player projection, typed/select gap evaluation, stored result snapshots, and GAPS prompts with paragraphs inside list items. Rendered-text limits exclude gap metadata; extraction preserves paragraph/list-item order and one newline between adjacent blocks; malformed empty list containers are rejected, and list/item/paragraph/inline nodes count toward the document node limit. It is synchronized with the latest #48 base. Independent review found and fixed a persistence-boundary bug: text gaps now reject NUL and unpaired UTF-16 surrogates with `TEXT_CONTAINS_UNSUPPORTED_UNICODE`. A separate review suggestion for a list node-limit regression test was implemented. Two independent reviews found no blockers or warnings. Antigravity `agy` passed 3 focused unit suites / 34 tests and the GraphQL integration suite / 22 tests. Full backend validation passed (186 suites / 1,343 tests); ESLint, Prettier and Nest build passed. Two `Lint PR` workflow runs for the prior GitHub head ended in `startup_failure` before job creation; PostgreSQL integration and browser verification remain unrun. Later open PRs #52–#89 add frontend, topic, media, copy, and catalog increments; several moderation/deletion workflows and integrated release verification remain outstanding.
- MATCHING backend PR #51 (`feat/learning-matching-backend`) adds matching draft/publication/answer validation, per-pair scoring and result snapshots, and deterministic right-side shuffling by opening seed and question ID. It rejects overlapping left/right element IDs at draft, publication, evaluation, and stored-player boundaries. The player projection now requires an explicit opening presentation seed; both production call sites pass the persisted seed. The branch is synced with the latest #50 head. Current-head Antigravity `agy` QA passed 5 focused suites / 44 tests and the GraphQL integration suite / 22 tests. Full backend validation passed (191 suites / 1,365 tests); ESLint, Prettier and Nest build passed. Two independent reviewers found no blockers; SonarCloud passes on current head and CodeRabbit skips stacked branches. PostgreSQL integration and Learning-specific browser QA remain unrun.
- PRs #52–#89 are open and unmerged. They cover GAPS/MATCHING frontend, topics, protected media, copies, catalogs, topic-player types, and MULTIPLE_CHOICE/GAPS/MATCHING authoring. Their branch-local checks do not constitute merged release evidence. Current PR bodies record each increment's focused QA and remaining limitations; full browser/release QA and several moderation/deletion workflows remain outstanding.
- Backend branch `feat/learning-inline-label-formatting-backend` is the next small increment, stacked on #51. It adds strict, bounded schemaVersion 1 inline-mark validation and updates the frontend document parser to preserve those marks. The exact mark shape is now documented in the feature and question contracts. The learner/editor UI does not yet create or visually render formatted labels; those frontend behaviors remain a separate increment. No database migration or new dependency is involved.

These notes describe delivered or in-progress slices and do not mark a plan phase complete until its full exit evidence is met.

## Execution checklist

- [x] 1. Resolve the product lifecycle decisions and agreed product rules. Exact payload/transport shapes for the remaining question types are still engineering gates documented in the question and lifecycle contracts.
- [x] 2. Review and implement the initial schema/dependency/CI scope in the merged Learning foundation. Future schema, dependency, or infrastructure changes still require their own approval.
- [x] 3. Integrate GraphQL, session handling, and the same-origin frontend transport for the standalone test flow.
- [x] 4. Deliver the standalone single-choice flow: create/save/publish, open, submit once, and read the result. The main browser path passed manual QA; expiry-boundary browser cases remain untested, so this is not a v1 release sign-off.
- [ ] 5. Complete all question types and the authoring experience. `SINGLE_CHOICE` and TEXT PRs #46/#47 are merged. MULTIPLE_CHOICE (#48/#89), GAPS (#50/#52) and MATCHING (#51/#53) increments remain open and unmerged. This branch adds mark validation and parser compatibility; authoring controls, rich rendering, preview, groups, and remaining shared authoring capabilities are still incomplete.
- [ ] 6. Complete topic authoring, independent copies, protected media, and atomic topic publication. Open PRs #54–#88 implement several stacked topic, media, copy, and player slices, but these PRs are unmerged and atomic publication plus complete integrated acceptance evidence remain outstanding.
- [ ] 7. Implement platform role operations, moderation, deletion, account-deletion integration, and retention cleanup. Schema foundations and access checks do not complete these workflows.
- [ ] 8. Complete paginated discovery/catalogs, topic counters, and release verification. Topic/test catalogs and the owned test library have open increments (#69–#74), but are not merged; Learning-specific Playwright coverage and full v1 release evidence remain.

## 1. Finalize state transitions and contracts

The product-level lifecycle and O-09 source/removal choices are resolved. Exact shapes for the remaining question types and some transport contracts remain engineering gates; settle them before implementing each dependent type. Map each mutation to caller permissions, expected revisions, repeat behavior, current-access checks, and error codes. Define ownership versus current/draft composition and the visibility/deletion/blocking precedence table. Include new, never-published, pending-removal and detached exercises.

The question contract supplies draft payloads, learner answer shapes, publication invariants, per-unit result fields and examples for all five kinds, but marks some concrete shapes as proposals. The lifecycle contract adds ordinary/privileged access matrices, composition and attempt transitions, denial precedence, replay/concurrency rules and SA-01–29 verification scenarios. Never-published exercise keep/delete, own unpublished draft copying and metadata-only deletion of eligible blocked tests are confirmed. Implement and verify each remaining technical contract with its feature; do not treat documentation examples as executable validation.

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

Run typecheck, lint, FSD checks, focused/full unit suites, database integration and Learning-specific Playwright scenarios for critical real-browser flows. Check production builds separately. Assess bounded queries, moderation impact pagination, draft/submit payload limits and media cleanup eligibility under expected load. Verify migrations/rollback in an isolated environment only after approval.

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

## Current evidence (2026-12-08)

PR [#44](https://github.com/VitrikushIhor/dash-stack/pull/44) is merged into `dev` at `578b28ca`. It delivers the Learning backend and frontend for standalone single-choice authoring and taking: draft creation/save/read, publication and visibility, ticketed opening, whole-test submission, and result retrieval. CI passed backend/frontend builds, lint, tests, integration, Docker builds, security audit, SonarCloud, and Vocabulary Browser E2E. Manual browser QA passed the exercised main flow; expiry-boundary scenarios were explicitly not tested.

The Learning Prisma models include topic, media, copy/provenance, and moderation foundations, but those do not represent working topic/media/moderation product flows. The handoff document tracks remaining work and known limits. Do not mark v1 complete until every required type and topic/moderation/catalog lifecycle is implemented and its acceptance evidence is recorded.

PRs #46 and #47 are merged into `dev`. PR #48 adds MULTIPLE_CHOICE backend support; its full backend validation, lint, build, formatting, focused Antigravity QA, PostgreSQL integration, backend Docker build and repository Vocabulary Browser E2E passed. Learning-specific browser QA was not run. CodeRabbit was skipped and the separate Lint PR workflow failed before job startup. The non-blocking security audit reported 102 dependency vulnerabilities; this PR does not change dependencies.

PR #89 is the clean MULTIPLE_CHOICE frontend replacement stacked on #48. Two independent reviews found no blockers; two CodeRabbit findings were independently checked and found non-reproducible. Focused Antigravity QA passed 4 frontend files / 43 tests; frontend validation and production build passed. Browser QA was not run. PR #49 is draft and superseded. PR #50 is open and synchronized with #48; its final diff adds bounded GAPS list-item prompts, visible-text accounting, malformed-list rejection and a node-limit regression test. Antigravity `agy` passed 3 focused unit suites / 34 tests and 1 GraphQL integration suite / 22 tests. Full backend validation passed with 186 suites / 1,343 tests; ESLint, Prettier and Nest build passed. Two Lint PR workflow runs for the prior updated head failed before job startup; PostgreSQL integration and browser verification remain unrun.

PR #51 is stacked on #50 and is synced with its latest head. On current head `69e48efb`, Antigravity `agy` passed 5 focused unit suites / 44 tests and 1 Learning GraphQL integration suite / 22 tests. Full backend validation passed (191 suites / 1,365 tests), as did ESLint, Prettier and Nest build. The projection requires an explicit opening seed. Two independent reviewers found no blockers; SonarCloud passes on the current head and CodeRabbit skips stacked branches. PostgreSQL integration and Learning-specific browser QA remain unrun. PRs #52–#89 remain open stacked increments and do not count as merged release evidence.

## Current increment evidence (2026-12-08)

Branch `feat/learning-inline-label-formatting-backend` is based on the current PR #51 head `69e48efb`. It defines schemaVersion 1 text-node marks as strict `{ type }` objects, allowlists bold/italic/underline, rejects duplicate marks, and bounds each text node to three marks. Backend parsing and the frontend draft/player parser preserve the mark metadata; rendered-text extraction still uses only the text value. The mark shape is recorded in the feature and question contracts. This increment makes no GraphQL SDL, database migration, dependency, or generated-client change.

- TDD focused backend suites: 2 files / 35 tests passed; the new acceptance cases first failed because marks were rejected, then passed after validation was added.
- Backend full validation: TypeScript and 191 suites / 1,370 tests passed. Backend ESLint, Prettier check, and Nest build passed.
- Frontend focused model suite: 1 file / 13 tests passed. Full frontend suite: 227 files / 1,023 tests passed. Frontend GraphQL check, type-check, lint, FSD, Prettier and Knip command passed; ESLint reports two existing shared-UI warnings and Knip reports existing unused exports/types. Production build passed (20/20 static pages) with the existing shared-UI and Next ESLint plugin warnings.
- Two independent review agents found no blockers. They confirmed strict allowlists, bounds, parser/persistence preservation, and no migration. The editor/player still render plain text; visual formatting and authoring controls remain separate required work.
- Antigravity `agy` QA on this branch passed independently: frontend `node ./node_modules/vitest/vitest.mjs run src/views/learning/model/learning-content.test.ts` (exit 0; 1 file / 13 tests) and backend `node ./node_modules/jest/bin/jest.js --runInBand src/learning/tests/unit/application/learning-document.schema.spec.ts src/learning/tests/unit/application/matching-question-draft.schema.spec.ts` (exit 0; 2 suites / 35 tests). The worktree was explicitly added with `--add-dir`; no files were edited and no network was accessed.
