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

- The single-choice backend and frontend vertical flow is merged to `dev`.
- The TEXT backend PR #46 and frontend PR #47 are merged to `dev`. Their unit, PostgreSQL integration, static/build and focused Antigravity checks passed; no full live Learning browser-to-backend flow was run for those increments.
- MULTIPLE_CHOICE backend PR #48 (`feat/learning-multiple-choice`) is open against `dev` and has not been merged. Latest CI run `47849882706` completed successfully, including backend tests, PostgreSQL integration, lint, build, and Docker build. Its Vocabulary Browser E2E job is not Learning-specific browser QA. The Security Audit workflow job reports success despite `pnpm audit` finding 102 existing dependency vulnerabilities (3 low, 46 moderate, 50 high, 3 critical); this increment adds no dependencies.
- MULTIPLE_CHOICE frontend PR #49 (`feat/learning-multiple-choice-frontend`) is open and stacked on #47; it requires backend PR #48 for the integrated flow. Independent review found no blockers. Antigravity `agy` passed 5 focused files / 46 tests; frontend validation, production build, and pre-commit backend validation passed. SonarCloud passes on current head `b344fd42`. Browser QA of this current branch has not run; earlier browser evidence is not counted.
- GAPS backend/frontend PRs #50/#52 and MATCHING backend/frontend PRs #51/#53 are open and unmerged. PR #52's code/test commit `c49771c8` is synchronized with current #49 head `b344fd42`; follow-up commits only refresh verification docs. It preserves complete typed-result checks, rejects duplicate player question IDs, and factors repeated test fixtures. Independent review found no remaining blockers or warnings. Antigravity `agy` passed the full frontend suite (231 files / 1,039 tests) and focused checks passed (5 files / 41 tests); type-check, FSD, ESLint and formatting passed. SonarCloud's current PR analysis passes with 0.0% new duplicated lines (0 duplicated lines); the earlier 6.6% result was for the prior head. Production build passed on the synchronized runtime code with loopback URLs because environment validation requires `NEXT_PUBLIC_APP_URL` and `API_URL`; the later changes were test-only. Backend pre-commit validation passed 181 suites / 1,289 tests. ESLint retains two warnings in existing shared UI files. GitHub reports the PR merge state as CLEAN, while its check summary currently lists only skipped CodeRabbit. Browser QA was not run.
- Matching frontend PR #53 is synchronized locally with PR #52 head `da1ff167` in merge commit `53c2f3c5`. It adds matching authoring, learner submission/results, a deterministic right-side shuffle keyed by opening and question, cross-side ID rejection in draft/player/publication validation, and collision-free select placeholders. Independent review found no blockers; matching-side rich formatting remains a gap because v1 requires bold, italic, and underline labels. Direct local checks on the synchronized worktree pass: full frontend Vitest (234 files / 1,065 tests), TypeScript, ESLint (0 errors; 2 existing shared UI warnings), FSD, Prettier and production build (20/20 static pages). The merge commit hook also passed frontend validation and backend tests (181 suites / 1,289 tests). Antigravity `agy` QA is pending trust permission for this worktree; earlier `agy` evidence (233 files / 1,056 tests) belongs to the pre-sync base. The synchronized base includes `SINGLE_CHOICE`, TEXT, MULTIPLE_CHOICE and GAPS player flows; matching completes the fifth type. Protected image delivery and matching-side rich formatting remain incomplete. Browser QA was not run for the synchronized head.
- PR #52 follow-up GAPS frontend changes are committed in `fd297100` and pushed to the open, unmerged PR. They add structured list prompts and render inline gaps inside list paragraphs, count visible prompt text for publication limits, and retain gap markers in result feedback. Two independent reviews found no blockers; the initial list-marker warning was fixed with visible bullet/decimal styles and a regression test. Current Antigravity `agy` checks pass: 4 focused files / 17 tests, TypeScript, ESLint, and Prettier. Full frontend validation and backend pre-commit validation also passed; the backend test hook initially exposed a missing native bcrypt binding in this worktree, restored locally from the same installed dependency before rerunning the hook successfully. ESLint retains two warnings in shared UI files, and Knip reports existing unused exports/types. The test command used the installed local Vitest binary because pnpm's registry signature verification failed in the Antigravity environment; network access and signature checks were not bypassed. Learning browser QA was not run. These follow-up changes do not complete all question-type authoring or release requirements.
- Topic authoring, copies, protected media, moderation, catalogs, mixed question flows and full release verification remain outstanding across open stacked PRs #54–#79. The merged standalone player currently covers `SINGLE_CHOICE` and `TEXT`; later open PRs add further types and topic flows but do not count as released v1 functionality.

These notes describe delivered or in-progress slices and do not mark a plan phase complete until its full exit evidence is met.

## Execution checklist

- [x] 1. Resolve the product lifecycle decisions and agreed product rules. Exact payload/transport shapes for the remaining question types are still engineering gates documented in the question and lifecycle contracts.
- [x] 2. Review and implement the initial schema/dependency/CI scope in the merged Learning foundation. Future schema, dependency, or infrastructure changes still require their own approval.
- [x] 3. Integrate GraphQL, session handling, and the same-origin frontend transport for the standalone test flow.
- [x] 4. Deliver the standalone single-choice flow: create/save/publish, open, submit once, and read the result. The main browser path passed manual QA; expiry-boundary browser cases remain untested, so this is not a v1 release sign-off.
- [ ] 5. Complete all question types and the authoring experience. `SINGLE_CHOICE` and TEXT PRs #46/#47 are merged. MULTIPLE_CHOICE PRs #48/#49, GAPS PRs #50/#52, and MATCHING PRs #51/#53 are open and unmerged; remaining shared authoring capabilities still require verification.
- [ ] 6. Implement topic authoring, independent copies, protected media, and atomic topic publication. The database schema foundation exists, but these workflows are not implemented.
- [ ] 7. Implement platform role operations, moderation, deletion, account-deletion integration, and retention cleanup. Schema foundations and access checks do not complete these workflows.
- [ ] 8. Complete paginated discovery/catalogs, topic counters, and release verification. Standalone test opening counts exist; catalog, Learning-specific Playwright coverage, and full v1 release evidence remain.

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

## Current evidence (2026-12-07)

PR [#44](https://github.com/VitrikushIhor/dash-stack/pull/44) is merged into `dev` at `578b28ca`. It delivers the Learning backend and frontend for standalone single-choice authoring and taking: draft creation/save/read, publication and visibility, ticketed opening, whole-test submission, and result retrieval. CI passed backend/frontend builds, lint, tests, integration, Docker builds, security audit, SonarCloud, and Vocabulary Browser E2E. Manual browser QA passed the exercised main flow; expiry-boundary scenarios were explicitly not tested.

The Learning Prisma models include topic, media, copy/provenance, and moderation foundations, but those do not represent working topic/media/moderation product flows. The handoff document tracks remaining work and known limits. Do not mark v1 complete until every required type and topic/moderation/catalog lifecycle is implemented and its acceptance evidence is recorded.

PR #46 and PR #47 are merged to `dev`. PR #48 has all reported CI jobs complete successfully but is still open. PRs #49–#79 are also open; their stacked code and checks do not count as merged release evidence. For PR #49, the latest code passed `agy` focused QA (5 files / 46 tests), frontend validation, production build and the pre-commit backend validation (181 suites / 1,289 tests). Its current parent branch is synchronized with #47. Browser QA for this latest multiple-choice frontend code was not run.

For PR #52, commit `fa0c3533` synchronized the branch with #49 at `b344fd42`; `c49771c8` deduplicated repeated test fixtures and editor setup. Its merged result schema enforces one same-kind result per player question, retains GAPS result/option validation, and rejects duplicate player question IDs. A regression assertion was observed failing before the uniqueness guard and passing after it. Independent review found no remaining findings. Antigravity `agy` reported 231 frontend files / 1,039 tests passed with zero failures; the focused GAPS/player/editor suite passed 5 files / 41 tests. TypeScript, FSD, full ESLint (two existing shared-UI warnings), Prettier and `git diff --check` passed. Production build passed with loopback URLs on the runtime-identical code before the test-only refactor. Pre-commit validation also passed GraphQL checks and backend type-check / 181 suites / 1,289 tests. SonarCloud's current PR analysis passes with 0.0% new duplicated lines; the previous head's 6.6% duplication finding was removed. GitHub reports PR #52 as CLEAN and currently lists only skipped CodeRabbit; the PR remains open and current-branch browser QA was not run.

## Current evidence (2026-12-09)

The matching-label-formatting frontend increment is open as draft PR #113 on `feat/learning-matching-label-formatting-frontend`, based on matching frontend PR #53. It adds matching-label bold/italic/underline authoring, strict mark parsing and rendering in learner/results views, and updates the answer-key selector to show the same formatting. Paste always prevents native rich-content insertion and accepts only plain text. Unsupported links/media are not represented in the label document. This frontend change depends on backend PR #90 for server-side acceptance and persistence of inline marks; until that prerequisite is integrated, formatted labels cannot be saved through the matching API.

Two independent architecture/security reviews found no blockers. The paste handling and answer-key rendering findings were fixed. Full frontend validation passed (GraphQL schema/client check, type-check, ESLint with the two existing shared-UI warnings, FSD, Prettier; Knip reports existing unused exports/types), and the full frontend suite passed (234 files / 1,068 tests). Production build passed with the inert `learning.example.com` / `api.example.com` URLs (20/20 static pages). Antigravity `agy` QA was attempted on the current branch but did not start: its eligibility check requires Google account verification. Therefore current-branch `agy` QA and browser QA are **NOT RUN**; local test results are not represented as Antigravity QA.

The choice-label formatting follow-up is open as draft PR #114, stacked on #113. It extends the same strict marks (`bold`, `italic`, `underline`) to single-choice, multiple-choice and selectable-gap option labels; adds authoring, player and result rendering; and shares the renderer from `learning/ui/learning-label.tsx`. Two independent reviews found no blockers. Full frontend validation passed (GraphQL schema/client check, type-check, ESLint with the two existing shared-UI warnings, FSD, Prettier; Knip reports existing unused exports/types), and the full suite passed (235 files / 1,077 tests). Production build passed with the inert example URLs and generated 20/20 static pages. `agy` was attempted twice for current-branch focused tests but failed its account eligibility check before running; current-branch `agy` and browser QA are **NOT RUN**. PR #114 depends on backend PR #90 for mark acceptance, persistence and the backend document limits; keep that integration gate explicit.

The label-document-limits follow-up is open as draft PR #115, stacked on #114. It mirrors the backend limits for each formatted label document (1 MiB serialized UTF-8, 10,000 document/paragraph/text nodes) and has rejection tests above each limit plus acceptance tests exactly at both boundaries. Two independent architecture/security reviews found no blockers or warnings. Full frontend validation passed (GraphQL schema/client check, type-check, ESLint with the two existing shared-UI warnings, FSD, Prettier; Knip reports existing unused exports/types); the full suite passed (235 files / 1,080 tests), and the production build generated 20/20 static pages. `agy` was attempted on the focused current-branch test but failed its account eligibility check before running. Current-branch `agy` and browser QA are **NOT RUN**. The code is aligned with backend PR #90; the integration dependency remains in the stack.

The rich-document-limits follow-up is open as draft PR #116, stacked on #115. It applies the backend's 1 MiB serialized UTF-8 and 10,000-node bounds to ordinary rich documents and nested GAPS prompts, in addition to formatted labels, and verifies over-limit rejection and exact-boundary acceptance. The first SonarCloud run failed its 3% new-code duplication gate (63.1%); the finding traced to repeated schema issue handling and boundary fixtures/assertions. Those repetitions were extracted into shared helpers and a common boundary test. SonarCloud passed on commit `e0d5837e`; an additional exact 10,000-node nested-list GAPS acceptance assertion was added after independent security review noted the coverage gap, and that latest head awaits CI/Sonar re-analysis. Frontend validation passed (GraphQL, type-check, ESLint with two existing shared-UI warnings, FSD, Prettier and Knip); the full suite passed (235 files / 1,085 tests), and the production build generated 20/20 static pages. Independent architecture/security re-reviews found no blockers; the nested-list boundary suggestion is now covered. `agy` was attempted for the focused current-branch test but did not start because Antigravity's eligibility check requires Google account verification; current-branch `agy` and browser QA are **NOT RUN**. Backend PRs #50/#90 remain integration dependencies; this draft is not merged.
