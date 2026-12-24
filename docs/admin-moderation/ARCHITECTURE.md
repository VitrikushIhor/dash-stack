# admin-moderation: architecture

Architecture of the Learning moderation console, the Angular app in `admin-moderation/`. The decision record is [ADR-0013](../adr/0013-admin-moderation-angular-app.md). Behaviour comes from the [logic map](../design-system/moderation-ui-logic-map.md) (§ numbers below point to it), and the look comes from the [design handoff](../design-system/moderation/README.md) (artboards `m01`–`m22`). The work is split into cards in the [backlog](../scrum/backlog/admin-moderation.md).

- **Audience:** agents and developers implementing or reviewing the console.
- **Status:** planned. No code exists yet. Card AM0-T1 creates the package.

---

## 1. Stack

Versions were checked on npm on 2026-12-16. Pin the majors below and take the latest minor when scaffolding.

| Concern    | Choice                                                                                                                      | Version                                                                                                                 | Notes                                                                                                                                                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework  | Angular (`@angular/core`, `@angular/cli`, `@angular/build`)                                                                 | 22.x (22.3)                                                                                                             | Standalone only. Zoneless and OnPush are the defaults. TypeScript pinned to `6.0.x` (peer of `@angular/build` is `>=6.0 <6.1`; npm `latest` is already 7.x, so never install it unpinned)                                         |
| UI kit     | Spartan UI: `@spartan-ng/brain` npm package plus Helm components copied in by `@spartan-ng/cli`                             | 1.x (1.11.3)                                                                                                            | Peer `@angular/* >=21 <23`, Tailwind `>=4`                                                                                                                                                                                        |
| Styling    | Tailwind CSS + `tw-animate-css`                                                                                             | 4.x                                                                                                                     | Tokens from the main app (§8)                                                                                                                                                                                                     |
| Dates      | `luxon`                                                                                                                     | 3.x                                                                                                                     | Required peer of `@spartan-ng/brain`                                                                                                                                                                                              |
| Icons      | `@ng-icons/core` + `@ng-icons/lucide`                                                                                       | 36.x                                                                                                                    | Spartan convention                                                                                                                                                                                                                |
| CDK        | `@angular/cdk` (overlay via Spartan, `scrolling`)                                                                           | 22.x                                                                                                                    | Virtual scroll                                                                                                                                                                                                                    |
| Tables     | `@tanstack/angular-table`                                                                                                   | 9.x (9.3.2)                                                                                                             | `injectTable`, signal-backed atoms                                                                                                                                                                                                |
| State      | `@ngrx/signals`                                                                                                             | 22.x                                                                                                                    | SignalStore, `rxMethod`                                                                                                                                                                                                           |
| GraphQL    | `@graphql-codegen/cli` + `typescript-operations` + `typed-document-node`, `@graphql-typed-document-node/core`, `graphql` 16 | Same pins as `frontend` (ADR-0011): cli 7.4.6, operations 6.2.0, typed-document-node 7.2.0, core 3.2.0, graphql 16.14.2 | Dev dependencies only. Upgrade both packages together, never one                                                                                                                                                                  |
| Validation | `zod`                                                                                                                       | 4.x                                                                                                                     | Only for `LearningJSON` content and envelopes                                                                                                                                                                                     |
| Unit tests | Vitest (Angular CLI builder) + `@testing-library/angular`                                                                   | Vitest 4.1 (same version as `frontend`), ATL 19.x                                                                       | Zoneless `TestBed` by default. `@angular/build` accepts `^4.0.8 \|\| ^5.0.0`. A second major in the workspace gets hoisted and breaks the frontend's `@testing-library/jest-dom` matcher types, so upgrade both packages together |
| E2E        | Playwright                                                                                                                  | repo version                                                                                                            | Same as `frontend/`                                                                                                                                                                                                               |
| Lint       | `angular-eslint` 22 + `typescript-eslint` + `@softarc/eslint-plugin-sheriff` 0.20 + Prettier                                | —                                                                                                                       | Sheriff enforces §3                                                                                                                                                                                                               |

**Node:** Angular 22 needs `^22.22.3`, `^24.15.0` or `>=26`. Add `"engines"` to `admin-moderation/package.json` and an `.nvmrc` with `22`.

**Package manager:** the app is a pnpm workspace member (`pnpm --filter admin-moderation <script>`). See [TD-009](../tech-debt/TD-009-admin-moderation-workspace-integration.md) for what is intentionally not wired yet.

---

## 2. Folder layout

```
admin-moderation/
  package.json, angular.json, tsconfig*.json, sheriff.config.ts, eslint.config.js,
  codegen.ts, proxy.conf.json, components.json (Spartan), .nvmrc
  src/
    main.ts, styles.css, index.html
    app/
      app.ts, app.config.ts, app.routes.ts
      shell/                       layout, navigation, access handling (bounded context "access")
        feature-layout/            sidebar, header, breadcrumb, theme/palette, access-lost banner
        feature-access-denied/
        feature-sign-in/           public /sign-in page (§9.1)
        feature-sign-out/          SignOutStore for the account menu and /denied (§9.1)
        data/                      my-role operation, access-store.ts
        model/                     PlatformRole, capability matrix (§1)
      domains/
        content-review/            §3–§5   m01–m07
          feature-find-content/
          feature-test-review/
          feature-topic-review/
          ui/                      read-only renderers: question types, groups, materials, media
          data/                    *.graphql, review-api.ts, media-api.ts
          model/                   content-reference parser, review models, Zod content schemas
        lineage-moderation/        §6–§7   m08–m12
          feature-lineage-block/   preview + block dialog + receipt
          ui/  data/  model/
        moderation-cases/          §8.1    m13–m14
          feature-resolve-case/
          ui/  data/  model/
        content-deletion/          §8.2    m15–m16
          feature-purge/
          ui/  data/  model/
        platform-admin/            §10     m17–m19
          feature-roles/
          feature-audit/
          ui/  data/  model/
      shared/
        api/                       graphql-client.ts, gql-resource.ts, api-error.model.ts,
                                   error-codes.ts, auth-interceptor.ts
        state/                     with-request-status.ts, with-mutation.ts (SignalStore features)
        ui/                        helm/ (Spartan copies), data-table/, virtual-table/, copy-id/,
                                   receipt-card/, reason-field/, confirm-dialog/, state-panel/,
                                   skeletons/
        util/                      reason-rules.ts, clipboard.ts, relative-time.ts, ids.ts
        generated/                 graphql.ts (codegen output, committed)
      testing/                     test helpers, GraphqlClient fakes, fixtures
```

Inside a domain, folders are **layers**. Domains are **bounded contexts**: each one owns its operations, models and screens.

---

## 3. Dependency rules

```
shell        → domains/*/feature-* (routes only), shared/*
feature-*    → ui, data, model (same domain), shared/*
ui           → model (same domain), shared/ui, shared/util
data         → model (same domain), shared/api, shared/state, shared/generated, shared/util
model        → shared/util
shared/ui    → shared/util
shared/api   → shared/generated, shared/util
shared/state → shared/api, shared/util
```

- **No domain imports another domain.** Cross-domain journeys go through the router only, for example test review → `/tests/:testId/lineage`, or audit row → `/cases/resolve?caseId=…`.
- `shell/data/access-store` is the only global store. Domains read the role through `shared/api`'s access port (an `InjectionToken`), not by importing `shell`.
- Each domain and folder exposes a public `index.ts`. Deep imports are forbidden.
- **Enforcement.** `sheriff.config.ts` tags modules `domain:<name>`, `type:feature|ui|data|model|shell|shared`. The ESLint rules `@softarc/sheriff/dependency-rule` and `@softarc/sheriff/deep-import` run in `lint`.

---

## 4. Domains and routes

All routes are lazy (`loadChildren`/`loadComponent`). Guards are `canMatch` with the role capability (§1). A route the role cannot use never matches: with no session the guard redirects to `/sign-in?returnUrl=…`, with a session but no role to `/denied`, when the server could not be reached to `/unavailable`, and with a role that lacks the capability to `/`. There is no not-found page; unknown paths redirect to `/`.

| Domain             | Route                    | Roles         | Operations                                                                                    | Artboards                         |
| ------------------ | ------------------------ | ------------- | --------------------------------------------------------------------------------------------- | --------------------------------- |
| content-review     | `/`                      | all           | — (local parser)                                                                              | m01–m03                           |
| content-review     | `/tests/:testId`         | all           | `reviewLearningTest`                                                                          | m04, m05                          |
| content-review     | `/topics/:topicId`       | all           | `reviewLearningTopic`, `POST /api/learning/media/:assetId/review/topics/:topicId`             | m06, m07                          |
| lineage-moderation | `/tests/:testId/lineage` | Senior, Admin | `previewLearningTestLineageBlockImpact`, `blockLearningTestLineage`                           | m08–m12                           |
| moderation-cases   | `/cases/resolve`         | Senior, Admin | `resolveLearningModerationCase`                                                               | m13, m14                          |
| content-deletion   | `/deletion`              | Admin         | `purgeLearningContent`                                                                        | m15, m16                          |
| platform-admin     | `/roles`                 | Admin         | `learningPlatformRoleAssignments`, `changeLearningPlatformRole`, `revokeLearningPlatformRole` | m17, m18                          |
| platform-admin     | `/audit`                 | Admin         | `learningPlatformAuditEvents`                                                                 | m19                               |
| shell              | `/denied`                | —             | —                                                                                             | m20                               |
| shell              | `/unavailable`           | —             | —                                                                                             | `SIGN_IN_ERROR_COPY.unreachable`  |
| shell              | `/sign-in`               | public        | `POST /api/auth/login`                                                                        | none, see design README "Sign-in" |

Breadcrumbs come from route `data: { breadcrumb }`, for example `Find content › Test review › Lineage block`. Hidden navigation items are removed, not disabled (design README).

**Shell (AM2-F1).** `app.routes.ts` nests every console page under `shell/feature-layout`'s `ConsoleLayout`; `/sign-in`, `/denied` and `/unavailable` sit outside it. Content routes share one empty-path parent (`canReview`, breadcrumb "Find content"), so `/tests/:testId/lineage` gets the full trail.

- The breadcrumb reads each route's **own** `routeConfig.data.breadcrumb`, not `snapshot.data`, because empty-path children inherit their parent's data and would repeat its crumb.
- `canMatchCapability(capability)` (`shell/data`) returns `true`, or a redirect: `/denied` when there is no role, `/unavailable` when the server could not be reached, `/` when the role lacks the capability. Unknown paths redirect to `/`.
- Each domain feature exports a placeholder page (`am-page-header` only) until its card replaces it; the route stays the same.
- The sidebar uses the console's own cookie `am_sidebar_state` (the main app's `sidebar_state` is shared on `localhost`) and a layout-scoped `HlmSidebarService`. At ≤ 768 px Spartan renders it as a sheet; links close it.

**Test review (AM3-F2).** `TestReviewStore` (`content-review/data`) is provided by the `TestReview` component, like `RecentlyOpenedStore` on Find content, so it dies with the page.

- **One audit event per open.** The `gqlResource` variables read only the store's `request` (`{ testId, reason }`). The page sets it once per route test ID, with the reason from navigation state (`ReviewNavigationState.reviewReason`, read with `readReviewReason`). Only "Review with reason" and Retry send another request.
- **Capabilities in domains.** `ACCESS_PORT.can(capability)` answers from the shell's matrix, so domain screens never import `shell`. "Preview lineage block" needs `canPreviewLineage`; "Permanently delete" needs `canPurge`.
- **Router contracts.** Lineage: `/tests/:testId/lineage` (AM4-F1). Deletion: `/deletion?kind=test|topic&targetId=<id>` (`PURGE_TARGET_QUERY_PARAMS`); AM5-F2 reads these two query parameters to prefill the form.
- **Rich text.** `LearningJSON` documents are structured JSON, not HTML. The Zod schemas in `model/test-content.schema.ts` are `.strict()`, so they are also the allow-list of the main app: paragraphs, bold, italic, underline, gaps, and bullet or ordered lists in gap prompts. `ui/rich-text` renders them with interpolation only. There is no `innerHTML` and no sanitiser dependency.
- **Media.** Test content has no image nodes, and the backend serves moderation media per topic only (`POST /api/learning/media/:assetId/review/topics/:topicId`). `data/review-media` (`reviewMedia()`, a blob `httpResource` with object-URL revoke) and `ui/review-figure` (loading / unavailable / image) are ready for topic materials in AM3-F3.
- **Backend error codes.** The API sends a generic `extensions.code` (`FORBIDDEN`, `BAD_REQUEST`, `NOT_FOUND`) with the `LEARNING_ERRORS` text as the message. `shared/api/backend-error-messages.ts` maps known messages back to the README codes in `readFirstEnvelopeError`, so role codes reach `AccessStore` and self-moderation codes reach the screen.
- **Bundle.** The first `httpResource` consumer moves the resource runtime (about 24 kB raw, 6 kB gzip) into `main`, because `@angular/common/http` is already there for the interceptor. The initial warning budget was raised again later (see AM4-F1).

**Topic review (AM3-F3).** `TopicReviewStore` (`content-review/data`) follows the `TestReviewStore` pattern: provided by `TopicReview`, one `reviewLearningTopic` request per route topic ID (plus "Review with reason" and Retry); tabs, the accordion and `?exercise=` never send a request. `reviewErrorState` also maps `SELF_MODERATION_TOPIC_REVIEW` to the self-moderation state.

- **Validation.** `toTopicReview` validates the topic (`model/topic-content.schema.ts`, `.strict()`, the materials allow-list: paragraphs, headings 1–3 rendered as `h2`–`h4`, nested lists, quotes, figures, hard breaks, bold/italic/underline/link) and every exercise with `testContentSchema`. One failing exercise shows the "can’t be shown" state for the whole topic, so nothing a moderator should see is dropped silently.
- **Links.** `safeLinkHref` lets only absolute `http:`/`https:` URLs become links (`target="_blank"`, `rel="noopener noreferrer"`, as in the main app); any other `href` (`javascript:`, `data:`, relative…) renders as plain text. Text is interpolated only; no `innerHTML`.
- **Figures.** `ui/topic-materials` renders figures through a `figureTemplate` input, so the feature's `TopicFigure` owns `reviewMedia()` (with the reason the review was opened with). Each figure is `@defer (on viewport)`, so a topic with many images stays under the moderation media rate limit (20 per minute).
- **Exercises.** `ui/topic-exercises` uses the Brain accordion (`type="multiple"`) with the trigger in an `h3`, and the badges, copy ID and "Preview lineage block" (`canPreviewLineage`, link `/tests/:testId/lineage`) next to it, not inside the button. Keydown stops at the actions and the panel, because `BrnAccordion` prevents the default of Enter, Space and arrow keys on the whole accordion. Panels reuse `TestReviewBody` (`[framed]="false"`) inside `@defer (on idle)`.
- **Highlight.** `?exercise=<testId>` (`HIGHLIGHT_EXERCISE_QUERY_PARAM`) opens the Exercises tab with that exercise expanded, scrolls it to the top after the first render (`behavior: 'auto'` under `prefers-reduced-motion`) and focuses its trigger. An unknown ID is ignored (Materials, first exercise open).
- **Header.** `ui/review-header` (was `test-review-header`) is shared by both reviews; for private content opened with a reason it shows the m07 warning that quotes the reason.
- "Permanently delete topic" (`canPurge`) links to `/deletion?kind=topic&targetId=<id>` via `purgeTargetLink`. The title goes into "Recently opened" as `kind: 'topic'`.

**Lineage block preview (AM4-F1).** `LineageBlockStore` (`lineage-moderation/data`) is provided by the `LineageBlock` page. It is `withRequestStatus()` plus `withCursorPagination` (page size 20, `first` capped at the backend's 50), wired through `withFeature` so `load` reads the store's `request` (`{ testId, reason }`).

- **Audited pages.** Every preview page writes `MODERATION_LINEAGE_BLOCK_PREVIEWED`. A request is sent only when the page opens and on "Load more", Refresh, Retry and "Preview with reason"; typing a reason sends nothing, nothing refetches on its own.
- **Summary.** N, the blocked count, the root lineage ID and the numeric `scopeRevision` come from the first page (`summary`); K (`hiddenCount`) is `totalTestCount − loaded rows`, only once `hasNextPage` is false and the scope has not changed. `scopeRevision` is passed to the shared feature as a string for the page comparison.
- **Scope change.** A later page with another revision sets `lineageChanged` (not appended). A later page rejected with `BAD_REQUEST` (the backend's "Moderation review request is invalid" when the cursor test left the scope) is shown the same way. Both show the m09 banner; Refresh (banner or summary card) calls `refresh()`, which clears the summary and starts at page 1.
- **Errors.** `lineageErrorState` maps `SENIOR_MODERATION_ROLE_REQUIRED` to the m09 senior-only panel (the interceptor also reports it to the access port), `SELF_OWNED_LINEAGE_PREVIEW` / `SELF_CASE_LINEAGE_PREVIEW` to the self-moderation panel, `INVALID_MODERATION_REVIEW_REASON` (private anchor opened by an Admin) to the inline reason form, `NOT_FOUND`/`BAD_REQUEST` on the first page to "Not found or not reviewable". A network failure on the first page is the full network panel; on a later page an inline alert keeps the loaded rows and Retry asks for the same cursor. The submitted reason is sent with every later page.
- **Table.** `am-virtual-table` (row height 48, at most 10 rows tall) inside an `overflow-x-auto` wrapper with a 48 rem minimum width, so it scrolls sideways at 768 px. An empty page with `hasNextPage` shows the m09 "No tests you can see on this page" card with "Load more", never an empty state; an empty later page keeps the table and the button.
- **Bundle.** The first `am-virtual-table` consumer moves the CDK virtual-scroll code (about 31 kB raw, 7 kB gzip) into `main`: the overlay that Spartan loads eagerly imports `ScrollDispatcher` from the same CDK module, and esbuild keeps a module in one chunk. The initial warning budget is now 575 kB (558 kB after this card). Where it stands (AM review, 2026-12-20): `main` is 455 kB, of which Angular core, router and common are about 340 kB, the CDK 85 kB and `cn` (Spartan's class merging, used by `hlm()`) 34 kB; initial total with styles is 567 kB. Do not import `shared/util` from eager code: its index re-exports the validators and with them Signal Forms (about 75 kB).
- **Block hook for AM4-F2.** "Block lineage…" (destructive, last, only with `canBlock`) is disabled while `blockedTestCount > 0`, after a scope change or before the first page. Clicking it calls `requestBlock()`, which sets the page's `blockDialogOpen` signal. AM4-F2 binds its dialog with `[(open)]="blockDialogOpen"`, reads `store.blockTarget()` (`testId`, `totalTestCount`, `rootLineageId`, `expectedScopeRevision`) and calls `store.refresh()` from "Refresh preview". "Resolve a case…" in the already-blocked alert (`canResolve`) links to `/cases/resolve`.

**Block a lineage (AM4-F2).** `BlockLineageStore` (`lineage-moderation/data`, `withMutation('block')`) is provided by the `LineageBlock` page next to `LineageBlockStore`, so the page keeps one mutation per store. `am-block-lineage-dialog` (feature) wraps `am-confirm-dialog` with the impact text, `am-reason-field` (hint "Shown in the audit log. 8–500 characters.") and the `hlm-checkbox` "I understand this blocks N tests" (Signal Forms: `validateReason`, `validateAcknowledge`, `disabled` while pending).

- **Request.** `blockLearningTestLineage(testId, expectedScopeRevision, reason, confirmation, idempotencyKey)`: the revision is the first preview page's `scopeRevision`, the reason is trimmed, the confirmation is `LINEAGE_BLOCK_CONFIRMATION` (`CONFIRM_LEARNING_LINEAGE_BLOCK`, copied from the backend, TD-009). The key belongs to `{ testId, expectedScopeRevision, reason }`: Retry and Cancel + reopen with the same values reuse it; a changed reason or a refreshed revision gets a new one.
- **Errors (m11).** `blockLineageErrorState` maps scope/membership changed → warning with "Refresh preview" (the dialog closes, the preview reloads from page 1, the reason is kept and the acknowledgement is cleared because N may change); `LINEAGE_ALREADY_BLOCKED` → alert with "Resolve a case…" (`canResolve`) and Close only; `SELF_OWNED_LINEAGE_BLOCK` / `SELF_CASE_LINEAGE_BLOCK` → per-dialog alert, form kept, never access loss; role codes → "You no longer have permission to block lineages." with Close only (the interceptor also calls `ACCESS_PORT.downgrade`); `NOT_FOUND` → "Not found or not reviewable"; anything else (network, timeout, 5xx) → "The request did not finish." with Retry (same key). When a state removes the focused button, focus moves to the confirm button or to Close.
- **Receipt (m12).** A success replaces the preview with the receipt (title "Lineage blocked"): Case ID large with copy and the note to keep it, affected tests, root lineage, scope revision, "Resolve this case later…" (`canResolve`), "Back to test review", "Copy details", and the toast "Lineage blocked · N tests are no longer available to learners." The receipt gets focus. No preview is re-read after the block, so no extra `MODERATION_LINEAGE_BLOCK_PREVIEWED` audit event is written.
- **Contract for AM5-F1.** "Resolve this case later…" navigates to `/cases/resolve?caseId=<caseId>` (`RESOLVE_CASE_ID_PARAM = 'caseId'`, the raw `BlockedLearningTestLineage.caseId`). AM5-F1 should read the `caseId` query parameter (e.g. `withComponentInputBinding` input `caseId`), pre-fill the Case ID field with it, and send nothing until the user submits.

**Resolve a case (AM5-F1).** `ResolveCaseStore` (`moderation-cases/data`, `withMutation('resolve')`) is provided by the `ResolveCase` page (`/cases/resolve`, `canMatch` `canResolve`).

- **Form (m13).** Case ID (`validateEntityId`, 1–128 after trim, monospace) and Reason (`validateReason`) on the page. `?caseId=` is bound with `withComponentInputBinding` (input `caseId`) into a `linkedSignal` form model, so the field is pre-filled and nothing is sent until the user submits. "Resolve case…" marks both fields touched and focuses the first invalid one, otherwise it opens the Alert Dialog ("Resolve this case?", the §8.1 text and "Case <trimmed id>"). Both fields are locked while the mutation runs.
- **Request.** `resolveLearningModerationCase(caseId, reason, confirmation, idempotencyKey)`: trimmed case ID and reason, `CASE_RESOLUTION_CONFIRMATION = 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION'` (copied, TD-009). The key follows the submitted values: Retry or Cancel and confirm again reuses it, a changed case ID or reason gets a new one, a success releases it.
- **Errors (m14).** `resolveCaseErrorState` maps `MODERATION_CASE_NOT_FOUND` (and a generic `NOT_FOUND`), `MODERATION_CASE_NOT_OPEN`, `SELF_OPENED_CASE_RESOLUTION`, `SELF_OWNED_CASE_RESOLUTION`, `MODERATION_CASE_SCOPE_UNRESOLVABLE` and the role codes to an alert inside the dialog with Close only; self-moderation codes never reach the access port, role codes do (through the interceptor). Anything else (network, timeout, 5xx) shows the README network copy "Couldn’t reach the server" with Retry (same key). Focus moves to the confirm button or Close when a state removes the focused button. Closing the dialog hides the error and keeps the form.
- **Receipt (m14).** A success replaces the form with the receipt and focuses it: "Case closed · N test and M topic restrictions lifted", Case ID with copy, State as a success badge (`ReceiptRow.isBadge`, `CLOSED` → "Closed"), "Closed at" (`15 Dec 2026, 10:42`), "Evidence kept until" (`14 Jan 2027`), both in `en-GB` local time, "Lifted" and "Copy details". No toast (none in the design).

**Permanent deletion (AM5-F2).** `PurgeContentStore` (`content-deletion/data`, `withMutation('purge')`) is provided by the `PurgeContent` page (`/deletion`, `canMatch` `canPurge`). One store is enough: `purgeLearningContent` takes the kind as its `targetKind` argument, so tests and topics share one mutation.

- **Form (m15).** A danger-zone card (`ring-destructive`, because `hlmCard` draws its edge with a ring; "Danger zone" heading) with the Test / Topic `hlm-toggle-group`, Target ID (`validateEntityId`, monospace), Reason (`validateReason`) and "Type DELETE to confirm" (`validateTypedConfirmation`, exact and case-sensitive). The danger text follows the toggle. `?kind=` and `?targetId=` are bound with `withComponentInputBinding` into a `linkedSignal` form model, so the review pages' "Permanently delete" links pre-fill the card and nothing is sent until the user submits; an unknown kind selects Test. The query names are duplicated in `content-deletion/model` (`PURGE_TARGET_QUERY_PARAMS`), because domains never import each other.
- **Gate.** "Delete permanently" (destructive) stays disabled until the reason is valid and DELETE is typed. Clicking it validates the Target ID (error and focus) or opens the destructive Alert Dialog ("Permanently delete this {test|topic}?", the §8.2 text and "{Test|Topic} <trimmed id>", Cancel first with initial focus). All fields are locked while the mutation runs.
- **Request.** `purgeLearningContent(targetKind, targetId, reason, confirmation, idempotencyKey)`: `TEST` / `TOPIC`, trimmed ID and reason, `PURGE_CONFIRMATION = 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION'` (copied, TD-009). The typed DELETE is never sent. The key follows `{ kind, targetId, reason }`: Retry or Cancel and confirm again reuses it, a changed kind, ID or reason gets a new one, a success releases it.
- **Errors (m16).** `purgeErrorState` maps under moderation (with "Resolve case…" to `/cases/resolve` when `canResolve`), kept as evidence, pinned in topic, self-owned, `NOT_FOUND` and the role codes to an alert inside the dialog with Close only. `PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE` is now a role code (`ROLE_ERROR_CODES`), so the interceptor reports it to the access port; self-owned content never does. Anything else (network, timeout, 5xx) shows "Couldn’t reach the server" with Retry (same key).
- **Receipt (m16).** A success replaces the card with the receipt and focuses it: "Deleted N tests and M attempts" (singular for 1), Target as a kind badge (`ReceiptRow.tag`) plus the ID with copy, "Deleted at" (`15 Dec 2026, 11:05`, `en-GB` local time), "Tests deleted" (`4 (topic exercises)` for a topic), "Attempts deleted" and "Copy details". No toast (none in the design).
- **Monospace.** `--font-mono` was never defined, so every `font-mono` ID fell back to Inter; `styles.css` now sets the design's stack (`ui-monospace, SFMono-Regular, Menlo, monospace`), which also fixes the IDs on the other screens.

**Platform roles (AM6-F1).** The `PlatformRoles` page (`/roles`, `canMatch` `canManageRoles`) provides three stores, one mutation each: `RolesStore` (`withCursorPagination` over `learningPlatformRoleAssignments(first: 50 ≤ 100, afterUserId)`), `ChangeRoleStore` (`withMutation('change')`, assign and change) and `RevokeRoleStore` (`withMutation('revoke')`). The mutation stores inject `RolesStore` and update the loaded rows in place (replace, sorted insert, remove), so a success never reloads the list.

- **Table (m17).** `shared/ui/virtual-table` (row 53 px, at most 10 visible rows) with User ID (full ID, copy, outline "You" badge on the signed-in account), Role badge and the row actions "Change role…" / "Revoke…" (aria-labels carry the user ID). The revision is kept on the row and never shown. "Load more" stays an explicit button; a failed later page keeps the rows and shows an inline alert whose Retry reuses the cursor. A new assignment is inserted only inside the loaded, `userId`-ordered range: past the last row while more pages remain, it appears when the user loads that page.
- **Dialogs (m18).** `am-change-role-dialog` covers "Assign role…" (User ID, `validateEntityId`, monospace; role defaults to Moderator; "Give **role** to `id…`?") and "Change role…" ("Change `id…` from **old** to **new**?"). The role is an `hlm-select` whose content uses `*hlmSelectPortal`, so it opens in an overlay above the Alert Dialog; without the portal the list renders inline and cannot be picked. Choosing Platform administrator for an account that is not one shows the admin warning. `am-revoke-role-dialog` is destructive ("Remove **role** from `id…`? They keep their normal account."); on the signed-in row it adds the own-role warning and the button reads "Revoke my role". Both reset their Signal Form when the target changes (new row, or a new assign session after a success), and keep it after Cancel so the idempotency key is reused.
- **Request.** `changeLearningPlatformRole(targetUserId, role, expectedRevision, reason, confirmation, idempotencyKey)` sends the loaded row's revision, or `null` when the account is not in the loaded rows; `revokeLearningPlatformRole` always has a row revision. `ROLE_CHANGE_CONFIRMATION = 'CONFIRM_PLATFORM_ROLE_CHANGE'` is copied (TD-009). The backend rejects `\r`, `\n` and `\t` in role reasons, so `normalizeRoleReason` turns runs of them into one space before trimming.
- **Receipts.** Shown above the table and focused: "Role assigned" / "Role changed" (User ID, Role, Revision), "Role revoked" (User ID) and, for `changed: false`, the neutral "No change: the user already has this role." (`am-receipt-card` gained `tone="neutral"`: info icon, foreground heading, no revision).
- **Errors.** `roleErrorState` maps revision conflict (Reload: closes the dialog and reads page 1 again), last administrator, target not found, invalid change or revocation, and the role codes. `PLATFORM_ADMIN_REQUIRED` is reported to the access port by the interceptor (AM2-F2 banner) and leaves Close only; anything else is the retryable network copy (same key).
- **Own role.** `AccessPort` gained `currentUserId()` (from `/api/me` `id`, kept in `AccessStore.userId`) and `reloadAccess()` (`AccessStore.reloadAfterRoleError()`). Revoking one's own role, or changing it away from Platform administrator, calls `reloadAccess()`, so the shell re-reads the role and runs the access-loss flow.
- **768 px.** The three columns need about 48 rem, so at 768 px the table scrolls horizontally inside its card (as the lineage table does) instead of wrapping the IDs.

**Audit log (AM6-F2).** The `AuditLog` page (`/audit`, `canMatch` `canReadAudit`) provides `AuditLogStore` (`withCursorPagination` over `learningPlatformAuditEvents(first: 50 ≤ 100, after)`, newest first). The backend may audit each read, so a page is requested only on open, "Load more" and Retry; nothing refetches on its own.

- **Table (m19).** `shared/ui/virtual-table` (row 64 px so a reason and "Resolve case…" fit, at most 10 visible rows). Columns: When (`formatAuditWhen`: today "11:05 · 4 minutes ago" via `formatRelativeTime`, yesterday "Yesterday 16:20", older "3 Nov 2026"; full local date and time in the `title`, ISO in `datetime`), Action (`AUDIT_ACTION_LABELS`, logic map §10.4; an unknown action is shown as its raw code), Actor (`user:<id>` → "User" + short ID with the full ID in the title, the bootstrap key → "System (bootstrap)" in grey, anything else raw), Target (kind badge, short ID, copy button named after the kind; `TEST` / `TOPIC` link to `/tests/:id` / `/topics/:id`), Reason (the two system values in grey as "Public content review" / "Public lineage preview", an empty reason as "—"), Kept until (`expiresAt` as a local date). Dates use the `en-GB` format of the artboard in the browser's time zone.
- **Resolve case…** On every row whose `caseId` is set, linking to `/cases/resolve?caseId=<caseId>`, and only with `canResolve`. The backend derives the nullable `LearningPlatformAuditEvent.caseId`: the target of a `MODERATION_CASE` event, and the case a `MODERATION_LINEAGE_BLOCKED` event opened (recorded in its `details`, since the target is the root lineage); other events have none. So the m19 button shows on both the case-resolution and the lineage-block rows.
- **Width.** The six columns need about 59.5 rem; the table has a 63.5 rem minimum (the content column at 1440 px) and scrolls sideways inside its card below it (m22), instead of widening `main` to the artboard's 1184 px.
- **States.** Skeleton on open; a first page that fails shows the network panel with Retry; a role code (`PLATFORM_ADMIN_REQUIRED`) goes to the access port through the interceptor and the page shows "Platform administrators only."; a later page that fails keeps the rows with an inline Retry (same cursor). An empty page with `hasNextPage` shows only "Load more"; the empty state appears only when nothing is left.

---

## 5. Data access

### 5.1 GraphQL contracts

- Operations live in `domains/<domain>/data/operations/*.graphql`; the role query lives in `shell/data/operations/`. Name each operation after its screen use: `ReviewLearningTestForModeration`, not `Query1`.
- `codegen.ts` reads the schema from `../backend/schema/learning.graphql`, matches `src/app/**/*.graphql` and writes `src/app/shared/generated/graphql.ts`. Use the `typescript-operations` and `typed-document-node` plugins, not the client preset, with the same `config` as `frontend/codegen.ts`: `documentMode: 'string'`, `useTypeImports`, `enumsAsTypes`, `strictScalars`, `defaultScalarType: 'unknown'`, scalars `ID` → `string`, `LearningJSON` → `unknown`, `DateTime` → `string`. Commit the generated file.
- Scripts:
  - `graphql:generate` exports the backend schema (`pnpm --filter backend learning:schema`) and then runs codegen.
  - `graphql:check` fails on drift.

### 5.2 Transport

- **`GraphqlClient`** (`shared/api/graphql-client.ts`, `providedIn: 'root'`): `request<TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables): Observable<TResult>`. It POSTs `{ query: document.toString(), variables }` to `/graphql` (the backend serves GraphQL without the `/api` prefix that REST uses) through `HttpClient` (`provideHttpClient(withFetch(), withInterceptors([...]))`).
  - No `graphql` package and no AST printer in the browser bundle: string documents only, as in ADR-0011.
  - Every request has a 35 s timeout, the same as the main app's client. It is applied in the auth interceptor with `takeUntil(timer(35_000))` and not with `timeout({ first })`, because the HTTP backends emit a `Sent` event straight away, which would count as the first value and cancel the timer.
- **Envelope handling.**
  - `errors[]` becomes an `ApiError` with `code = errors[0].extensions.code`.
  - Partial data with errors is a failure.
  - A missing `data` is a failure.
- **Reads:** `gqlResource(document, () => variables | undefined)` wraps `httpResource` with `{ url: '/graphql', method: 'POST', body }` and a `parse` function that runs the same envelope handling. When the variables are `undefined`, the request is skipped. Results come back as `value()`, `status()`, `error()` and `isLoading()` signals.
- **Reviews are audited reads.** `reviewLearningTest` and `reviewLearningTopic` are queries, but every call records an audit event (`MODERATION_TEST_REVIEWED`, logic map §4). `httpResource` re-runs whenever a signal it reads changes, so each extra run is an extra audit entry. Rules:
  - the variables depend only on the route ID and the **submitted** reason, never on the live value of a form field;
  - the reason is optional (only an Admin needs it, for private content); it is committed by the "Review with reason" button or arrives in navigation state from Find content;
  - no automatic refetch: no polling, no reload on focus or reconnect. Reload only on an explicit user action.
- **Writes:** mutations run only inside stores through `withMutation` (§6). Writes are never fired from components.
- **Media:** content images use `POST /api/learning/media/:assetId/review/topics/:topicId` with `{ reason }`. The response becomes a blob in an object URL, with `revokeObjectURL` on destroy. The UI states are loading, unavailable and the image.

### 5.3 Errors

- `shared/api/error-codes.ts` holds a `const` map of the backend codes from the design README's "Error codes and copy". The union type is derived from it; `enum` is not used.
- Each domain owns a `copy` map from code to `{ title, detail?, action? }`. The text is the one in the design README; do not invent new copy.
- Role errors (`MODERATION_ROLE_REQUIRED`, `PLATFORM_ADMIN_REQUIRED`, `SENIOR_MODERATION_ROLE_REQUIRED*`) arriving mid-session are reported to `AccessStore.downgrade(code)` by the error interceptor. The store hides navigation, closes privileged routes and shows the banner (§8.3). The session is not touched.
- `UNAUTHORIZED`: refresh once via `POST /api/auth/refresh`, then replay the request. If the server rejects the refresh, or the replay is `UNAUTHORIZED` again, clear the stores and navigate to the console's own `/sign-in?returnUrl=<current path>` (§9.1). A refresh that fails with a lost connection, a timeout or a 5xx says nothing about the cookies: the session stays, the request fails with that error (`NETWORK_ERROR`, `TIMEOUT`) and the screen offers Retry.
  - Requests to `/api/auth/*` are never refreshed or replayed: a 401 from `login` means wrong credentials, and a 401 from `refresh` ends the session.
  - The backend answers an anonymous GraphQL call with HTTP 200 and `errors[0].extensions.code = UNAUTHORIZED`, so the interceptor reads the envelope as well as the status: both an HTTP 401 and that envelope code trigger the refresh.
  - **Access port.** `ACCESS_PORT` (`shared/api/access-port.ts`) is an `InjectionToken<AccessPort>` with `downgrade(code)` and `clearSession()`. The shell provides the real implementation; until then the default is a no-op.
  - **Single flight.** Parallel requests that get `UNAUTHORIZED` share one refresh (`shareReplay` of one in-flight call); each replays after it. Never more than one refresh at a time, and never a second refresh for the same request.

### 5.4 Writes: reason, confirmation, idempotency (§9)

- `reasonRules` (`shared/util/reason-rules.ts`): trim, 8–500 characters, message "Reason must be 8 to 500 characters." One shared Signal Forms validator, `validateReason` (`shared/util/validators.ts`, together with `validateEntityId`, `validateTypedConfirmation`, `validateAcknowledge`).
- Confirmation constants are sent only after the Alert Dialog is confirmed. They are not user input.
- **Idempotency key lifecycle** (`shared/util/idempotency.ts`, `createIdempotencyKeyTracker`):
  - the key belongs to a **snapshot of the submitted values** (target, reason, confirmation, expected revision), not to the dialog;
  - the first confirm creates `crypto.randomUUID()` for that snapshot;
  - Retry, or closing and reopening the dialog with the same values, reuses the key, so a request that reached the server before the network failed is not applied twice;
  - a new key is created only when a submitted value changes or after a success receipt.
- **Double submit:** `withMutation` uses `exhaustMap`, and the button is disabled with `aria-busy` while the mutation is in flight.

### 5.5 Runtime validation

Generated types describe the GraphQL shape, but `LearningJSON` (test and topic content) is `unknown`. Each domain's `model/` has Zod schemas for the content it renders: question types, groups, materials. They mirror `frontend/src/entities/learning/model/*.schema.ts`. Do not import from `frontend/`; copy, and log the duplication in TD-009.

---

## 6. State: NgRx SignalStore

- **One store per feature**, provided in the feature route (`providers: [LineageBlockStore]`). Stores die with the route, so access loss clears privileged data automatically.
- **Shared store features** in `shared/state/`:
  - `withRequestStatus()` adds `status: 'idle' | 'pending' | 'success' | 'error'` and `error: ApiError | null`, plus the computed flags `isPending` and `isError`.
  - `withMutation(name, () => ({ run, onSuccess }))` includes `withRequestStatus()` (do not add it again), adds `receipt`, a `[name](values)` method and `retry()`. The config is a factory so `run` can `inject(GraphqlClient)`. `run(values, idempotencyKey)` returns an `Observable`; `onSuccess(result, values)` builds the receipt. Internally an `rxMethod` with `exhaustMap`; the key is tracked per submitted values. One mutation per store.
  - `withCursorPagination(() => ({ load, pageSize }))` needs `withRequestStatus()` before it and adds `items`, `hasNextPage`, `endCursor`, `scopeRevision`, `lineageChanged`, `itemCount`, `loadMore()` (also loads the first page) and `reset()` (clears and reloads the first page). Used by lineage preview, roles and audit.
- **Store shape**: plain serialisable state, `withComputed` for derived values. For example, lineage summary: `hiddenCount = totalTestCount − entries.length`, which is known only once `!hasNextPage`.
- **Lineage specifics**: keep `scopeRevision` from the first page. If a later page returns a different one, set `lineageChanged` and stop appending; Refresh calls `reset()`.
- **Components** read stores through `inject(Store)` and signals; they never subscribe manually. Use `effect()` only for DOM or browser side effects: focus after a receipt, writing to `localStorage` for "Recently opened".

---

## 7. Components, forms, tables

**Components**

- Standalone, OnPush (default), `inject()`, `input()`/`input.required()`, `output()`, `model()`, `viewChild()`.
- Use `@if`, `@for` (with `track`), `@switch` and `@defer` for heavy review renderers. No NgModules, no constructor injection, no `@Input()` decorators.
- **Naming** follows the Angular v20+ style guide used by `ng new`: `test-review.ts` with `class TestReview`, `lineage-block-store.ts` with `LineageBlockStore`, `*.model.ts` for types, `*.spec.ts` for tests. Component selector prefix `am-`.
- **Files per component.** Each component is its own file. Its template lives in a sibling `<name>.html` (`templateUrl`), and its non-component types, constants and pure functions live in a sibling `<name>.model.ts` (domain-wide ones in the domain `model/`). Inline `template:` and `styles:` are rejected by ESLint (`component-max-inline-declarations`); test host components in `*.spec.ts` are exempt.
- **Feature components** (smart) own the store and routing params. **`ui/` components** (dumb) take inputs, emit outputs and have no `inject()` of data services.
- Host bindings go in the `host: {}` metadata, not in `@HostBinding`.

**Forms**: Signal Forms (`@angular/forms/signals`)

- Model is a `signal()`, schema via `form(model, path => { required(...); validate(...) })`, controls bound with `[formField]`.
- Layout uses Spartan `hlmField` / `hlmFieldLabel` / `hlmFieldError` / `hlmFieldDescription`. Test/Topic toggles use `hlm-toggle-group`.
- Shared validators: `reason` (8–500 after trim), `entityId` (non-empty, ≤128), `typedConfirmation('DELETE')`, `acknowledge` (checkbox must be true).
- **AM0-T4 findings (Angular 22.3.4, Spartan 1.11.3).** `[formField]` works natively on every Spartan control used here. None needs a `FormValueControl` wrapper, because Spartan's Brain directives provide a `ControlValueAccessor` and `FormField` supports one as its compatibility path. Evidence: `shared/ui/spartan-signal-forms.spec.ts` drives each control from the UI to the model, from the model to the UI, and checks the message shown through `hlmFieldError`.

  | Control                              | `[formField]` | Notes                                                                                                                                                                                      |
  | ------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `hlmInput`, `hlmTextarea`            | native        | `required` / `maxlength` / `minlength` from the schema reach the element as attributes.                                                                                                    |
  | `hlm-checkbox`                       | native (CVA)  | Use `inputId` plus `<label for>`; `aria-label` on the host is not forwarded to the button.                                                                                                 |
  | `hlm-select`                         | native (CVA)  | The trigger shows the raw value unless you pass `[itemToString]` to `hlm-select`.                                                                                                          |
  | `hlm-radio-group`                    | native (CVA)  | Give each `hlm-radio` an `inputId` and a `<label for>`.                                                                                                                                    |
  | `hlm-toggle-group` (`type="single"`) | native (CVA)  | Value is a `string`. It does not feed `hlmFieldError` (no `BrnFieldControl`), so bind `[forceShow]="field().touched() && field().invalid()"` on that field's error. Touched on blur works. |
  - `hlmFieldError` appears only after the control is touched (`spartanInvalid`). Mark everything with `form().markAsTouched()` on a failed submit.
  - Put the message text inside `hlm-field-error`, for example the first of `field().errors()`. Messages come from the `message` option of the schema rules.
  - Tests: jsdom needs stubs for `ResizeObserver` and `Element.scrollIntoView`; they live in `src/test-setup.ts` together with `@testing-library/jest-dom`.

**Shared UI kit** (`shared/ui`, AM1-T3). Copy is passed in by the domain; the kit only owns the generic strings named below.

- `am-copy-id`: monospace ID, `display="short"` (8 characters + "…", full ID in `title`) or `"full"`; the button is named "Copy <label>" and copies the full ID, then toasts "Copied · <Label> copied.". `copyWithToast()` is shared with the receipt.
- `am-reason-field`: `[field]` is a Signal Forms `FieldTree<string>` bound with `[formField]`; give it `validateReason`. Label "Reason", placeholder "Why is this action needed?", optional hint, counter "n / 500", the first error under the field (replacing the hint) once touched. Lock it with `disabled(path, () => store.isPending())`.
- `am-confirm-dialog`: Spartan Alert Dialog, `[(open)]`, `title`, `description`, `confirmLabel`, `submittingLabel`, `variant`, `confirmDisabled`, `submitting`, `(confirmed)`. Cancel comes first and gets initial focus. While `submitting` the confirm button is `aria-busy` and `aria-disabled` (it keeps focus), Cancel is disabled and Escape is ignored. Slots: `[amConfirmDialogAlert]`, default content, `[amConfirmDialogIcon]`. Without `confirmLabel` only Cancel (e.g. "Close") is shown.
- `am-receipt-card`: `role="status"` heading, `<dl>` rows (`ReceiptRow`: `isId`, `idLabel`, `note`, `isProminent`, `isBadge`), projected actions, "Copy details" last.
- `am-state-panel`: `kind` (`denied`, `not-found`, `self-moderation`, `network-error`) picks the icon and colour; `network-error` is `role="alert"`, the others `role="status"`. Actions are projected.
- `am-table-skeleton`, `am-review-skeleton`: m20 skeletons with an `sr-only` "Loading…" status.
- The `hlm-toaster` host is placed by the shell layout (AM2-F1).

**Tables**: TanStack Table v9

- `shared/ui/data-table` (`am-data-table`) takes `caption`, `columns`, `data` and `getRowId` from the feature and calls `injectTable` itself with `coreTableFeatures` (`tableFeatures({})`). It renders Helm table markup with `<caption class="sr-only">` and `<th scope="col">`. Cell components go through `flexRenderComponent` (re-exported from the barrel). Columns are typed `TableColumn<Row>`.
- Columns are defined in the domain `ui/` as typed `ColumnDef<Row>` arrays. Cells render small components, for example the copy-ID button and badges.
- IDs use a monospace font with an ellipsis; the copy button copies the full ID.

**Large lists**: CDK virtual scroll

- `shared/ui/virtual-table` (`am-virtual-table`, same inputs plus `hasNextPage`, `rowHeight` = 44, `viewportHeight`, `columnWidths`) wraps `cdk-virtual-scroll-viewport` and renders `table.getRowModel().rows` with `*cdkVirtualFor`.
  - **ARIA**: `role="table"` named by an `sr-only` caption through `aria-labelledby`. `aria-rowcount` counts the header row, so it is loaded rows + 1, or `-1` (unknown total) while `hasNextPage`. The header row has `aria-rowindex="1"` and data row `i` has `i + 2`.
  - **Why not `<table>`, `<caption>` and `<th scope>`**: the CDK viewport translates its content, so a table cannot be split into a pinned `thead` and a virtualised `tbody`. The component uses ARIA roles on `div`s instead (`columnheader`, `row`, `cell`). Use `data-table` when you need native table markup.
  - **Sticky header**: the header sits above the viewport, outside the scroll container (`scrollbar-gutter: stable` on both keeps columns aligned). A CSS `position: sticky` header inside the viewport was rejected: the translated content wrapper offsets it and the fixed-size strategy ignores its height.
  - **Verified in Chrome (dev server, 5,000 rows)**: about 15 to 18 row elements in the DOM; the scroll height is 220,000 px (5,000 × 44); after jumping to the middle and the end the first and last `aria-rowindex` were 2272 to 2289 and 4989 to 5001, and the header stayed at the same position; Tab moved through the "Open" buttons from row 1 past the initially rendered rows, the viewport scrolled with the focus and rows were recycled without losing focus.
  - jsdom has no layout, so `virtual-table.spec.ts` covers the caption, `aria-rowcount`, `aria-rowindex` of the header and that only a window of rows is rendered; the scrolling and focus checks above are manual.
- **Use it when a list can exceed about 100 loaded rows**: audit log, role assignments, lineage preview. Otherwise use the plain `data-table`.
- "Load more" stays a visible button below the viewport (design m08, m17, m19). Do not auto-load on scroll, because keyboard and screen-reader users need the explicit control.

---

## 8. Styling and themes

- `styles.css`: the Tailwind layers, Spartan's `hlm-tailwind-preset.css` (which brings `tw-animate-css` and the CDK overlay styles), then the main app's tokens:
  `@import '../../frontend/src/shared/styles/theme.css'` and `palettes.css`.
  This is a cross-package relative import, recorded in TD-009. It keeps one source of truth until the tokens move into a shared package.
  - Tailwind 4 runs through `@tailwindcss/postcss` (`.postcssrc.json`), like the main app.
  - The font is Inter, self-hosted from `@fontsource-variable/inter` (the main app loads it with `next/font`). No request goes to a font CDN.
- **Helm components** live in `shared/ui/helm/<name>/src`, with the alias `@spartan-ng/helm/<name>` in `tsconfig.json`. `components.json` uses the `vega` style. Add components with `ng g @spartan-ng/cli:ui --name=<name>`; the CLI then tries `npm install`, which fails harmlessly, so run `pnpm install` afterwards.
  - The copied Helm code is ours to edit. The `destructive` button variant is filled (`bg-destructive text-white`, `dark:bg-destructive/60`), as in the main app and the design README; vega ships a soft variant.
  - `provideSpartanHlm()` is in `app.config.ts`. It disables the CDK `usePopover` default so overlays stack above the toaster.
  - Icons are `@ng-icons/lucide`, registered with `provideIcons` in the component that uses them.
- Use semantic classes only: `bg-card`, `text-muted-foreground`, `bg-sidebar-accent`.
  - Success and warning text use `text-success-foreground` / `text-warning-foreground` (tokens added in #213), not raw `emerald` or `amber` classes. This replaces the older advice in the design README.
  - The design README's helper-variable map applies otherwise.
- Theme (light, dark or system) and palette (Blue, Indigo, Teal) are a `ThemeStore` in `shell/data`, persisted to `localStorage` (`am.theme`, `am.palette`) and applied as `class="dark"` and `data-palette` on `<html>`, the same mechanism as the main app. `app.config.ts` creates it in an app initializer; the header's `am-theme-menu` (Spartan dropdown menu) changes it.
- Layout:
  - desktop-first at 1280–1440 px;
  - at 768 px the sidebar is an off-canvas sheet, and tables scroll sideways inside their card (m22).

---

## 9. Access model (§1, §8.3)

- `AccessStore` state: `role: PlatformRole | null`, `status: 'unknown' | 'ready' | 'denied' | 'unavailable'`, `accessChanged: boolean`, `account: { displayName } | null` (sidebar footer). `provideAccessPort()` binds the shared `ACCESS_PORT`: `clearSession()` clears the store, `downgrade()` calls `reloadAfterRoleError()`.
- **AM2-F2.** `loadAccessOnStartup()` (`app.config.ts`, in `provideAppInitializer`) calls `AccessStore.load()`, which reads the role through `AccessApi` (a one-shot typed `GraphqlClient` call) before the first navigation.
  - `canMatchCapability` sends `status: 'unknown'` (no session, or the role could not be loaded) to `/sign-in?returnUrl=<requested URL>` (from `router.currentNavigation().extractedUrl`), `denied` to `/denied`, `unavailable` (the role request failed with anything but `UNAUTHORIZED`: no connection, timeout, 5xx) to `/unavailable`, where "Try again" reads the role once more, and a role without the capability to `/`.
  - `RefreshSession` does not navigate before the router's first navigation, so the startup role load does not race the initial navigation; the guard sends the user to sign-in instead.
  - The footer name comes from the main app's `GET /api/me` (first + last name, else first name, else email, as the main app's `getUserDisplayName`). It loads after a role is known and never blocks startup; a failure leaves only the role badge.
  - `reloadAfterRoleError()` sets `accessChanged`, re-reads the role (`exhaustMap`, so parallel role errors share one read) and calls `router.navigateByUrl(router.url, { onSameUrlNavigation: 'reload' })`. The banner (`shell/feature-layout/access-changed-banner.ts`, `role="alert"` as in m20) hides on "Go to Find content" or the next navigation to another URL.
  - `provideConsoleRouter()` adds `withAutoCleanupInjectors()`, so a closed route's injector, and the feature store provided on it, is destroyed.
  - `MAIN_APP_URL` (`shell/data`) is provided from `src/environments/environment.ts` (`mainAppUrl`).
- Capabilities are derived with `computed`:
  - `canReview`: all roles;
  - `canPreviewLineage`, `canBlock`, `canResolve`: Senior and Admin;
  - `canPurge`, `canManageRoles`, `canReadAudit`: Admin.
- **Startup:** an `APP_INITIALIZER`-style `provideAppInitializer` loads `myLearningPlatformRole` (AM-B1).
  - No session leads to sign-in (§5.3).
  - No role leads to `/denied`.
  - **Until AM-B1 ships, do not guess from 403s.** The backlog orders AM-B1 before the shell card.
- **Mid-session downgrade:** `downgrade(code)` re-reads the role. Then navigation recomputes, guards re-run with `router.navigateByUrl(currentUrl)`, privileged stores are destroyed with their routes, and the banner shows.
- **Self-moderation** codes are not access loss. They render the per-screen "Another staff member must handle this" state.

### 9.1 Sign-in and sign-out

The console has its own sign-in page. It does not send staff to the main app.

- **Route.** `/sign-in` lives in `shell/` and is the only public route. A user with a session who opens it is sent to `/`.
- **Method.** Email and password only, through `POST /api/auth/login` (`{ email, password }`). The backend sets the `httpOnly` access and refresh cookies on the response, and the proxy keeps them on the console's origin. There is no OAuth (its callback returns to the main app), no sign-up and no "remember me". "Forgot password?" opens the main app's `/forgot-password`.
- **Form.** Signal Forms with `hlmField*`. Email must be a valid address; password must not be empty and is never trimmed. Use `autocomplete="username"` and `autocomplete="current-password"`. The password lives only in the form signal: it is never stored, logged or kept after the request.
- **Submit.** The button shows "Signing in…" with `aria-busy`, and the form is locked. A second submit is ignored (`exhaustMap`). After success the shell re-runs the role load (§9):
  - a role → navigate to `returnUrl`, or to `/` when there is none;
  - no role → `/denied`.
- **Return URL.** Accept only an internal path: it starts with a single `/`, does not start with `//` or `/\`, and is not `/sign-in`. Anything else becomes `/`. This blocks open redirects.
- **Errors** (copy in the design README "Sign-in"): `401` wrong email or password, `403` email not verified, `429` too many attempts, network failure or timeout. Errors render with `role="alert"` above the button; the typed email is kept and the password is cleared.
- **Sign-out.** The sidebar footer account menu has "Sign out". It calls `POST /api/auth/logout`, then clears every store and navigates to `/sign-in`. Clearing the session (sign-out or an ended session) also removes what the person opened from this browser (`SESSION_STORAGE_KEYS` in `shared/api`, today "Recently opened"); theme and palette stay. If the call fails, a toast says so and the session stays.
- **AM2-F3.**
  - `safeReturnUrl` (`shell/model`) implements the return-URL rule; it also rejects control characters and whitespace (browsers drop tabs and line breaks, so `/\t/host` would become `//host`).
  - `SignInStore` (`shell/feature-sign-in`) is `withRequestStatus` plus an `exhaustMap` `rxMethod`, not `withMutation`: login has no idempotency key, and `withMutation` keeps the last values for Retry, which would keep the password. After `POST /api/auth/login` it runs `AccessStore.load()`; a role that cannot be read afterwards shows the network copy.
  - Copy mapping (`signInErrorCopy`): `400` (the login DTO rejects a password under 8 characters) and `401` read as "Wrong email or password."; `403` as not verified; `429` as too many attempts; anything else (status 0, timeout, 5xx) as "Couldn’t reach the server".
  - `redirectSignedInUser` (`canActivate` on `/sign-in`) sends any known session to `/`; a session without a role then lands on `/denied`.
  - `SignOutStore` (`shell/feature-sign-out`, `withMutation`) lives outside `shell/data` because `app.config.ts` imports `shell/data` eagerly and the toast code would otherwise grow the initial bundle by about 120 kB. `/denied` has its own `hlm-toaster`, since it sits outside the layout.
- **Shared cookies in development.** Cookies are not port-scoped, so on `localhost` signing in or out in the console does the same in the main app, and the other way round.

---

## 10. Testing

- **Unit (Vitest + Testing Library)**, alongside code as `*.spec.ts`:
  - `model/`: pure functions such as the content-reference parser, reason rules and the lineage hidden-count, tested with tables of cases.
  - **Stores**: through `TestBed` with a fake `GraphqlClient`, the only mock boundary. Cover success, every mapped error code, retry with the same idempotency key (also after the dialog is reopened), and a new key after a form change.
  - **Components**: Testing Library queries by role and label. No `By.css`, no test IDs unless unavoidable.
- **No `any` in tests**; fixtures are typed with the generated types.
- **E2E (Playwright, AM7-T2)**: `admin-moderation/e2e/`, run with `pnpm --filter admin-moderation e2e` against an **isolated** stack only (README "E2E smoke tests").
  - Accounts come from `backend/prisma/seed-moderation-e2e.ts` (run by `e2e:seed`; refuses any database that is not local or whose name lacks `e2e`). The admin is bootstrapped with the real use case; the setup project restores the other roles through `changeLearningPlatformRole` and saves one console session per role (`storageState`), so specs never sign in again and stay under the login rate limit.
  - Content is owned by a separate author account and published fresh per run through the GraphQL authoring API, so no staff account moderates its own content and runs never share moderation state.
  - The 30-day rule: the purge spec moves the closed case's `closed_at` and `evidence_expires_at` back 31 days in the isolated database, then runs the real `learning:cleanup:expired-moderation-evidence` job.
  - One worker (the flows share the staff accounts and roles), role/label locators, no fixed waits. Specs are `*.e2e.ts`, outside `src/`, so Vitest never loads them; `tsconfig.e2e.json` type-checks them in `type-check`.
  - No CI job yet (TD-009); the README describes the job to add.
- `validate` script = `type-check` + `lint` (with Sheriff) + `format:check` + `graphql:check` + `test` + `build`.

---

## 11. Development setup

- `proxy.conf.json` forwards `/graphql` and `/api` to `http://localhost:8000`. Sign in on the console's `/sign-in` page (§9.1). A session from the main app on `localhost:3000` also works, because cookies are not port-scoped.
- **Main app URL.** `environment.mainAppUrl` (`http://localhost:3000` in development) is used for "Back to Dash Stack" and "Forgot password?". It is never hardcoded in components.
- **Allowed origin.** The global `CsrfOriginGuard` checks every non-GET request, and every GraphQL call is a POST, reads included. The browser sends `Origin: http://localhost:4200`, and the proxy does not rewrite it. So `CORS_ORIGINS` in `backend/.env` must contain `http://localhost:4200` (it is in `.env.example`). Without it, every request fails with 403 "Request origin is not trusted".
- **Staff role:** use `pnpm --filter backend learning:platform:bootstrap-admin` for the first admin, then assign Moderator and Senior roles from the console. E2E uses its own seeded accounts (AM7-T2).
- **Agent tooling** (local, not committed, like the existing `.claude/` setup):
  - skills `angular-developer`, `angular-new-app`, `spartan`;
  - MCP `angular-cli` (`ng mcp`) and `spartan-ui` (`@spartan-ng/mcp`);
  - rule file `.agents/rules/admin-moderation.md`, scoped to `admin-moderation/**`.

---

## 12. Open points

| #   | Topic                                                                               | Where it is handled                                                           |
| --- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | Role query (G1)                                                                     | AM-B1, before AM2                                                             |
| 2   | Production domain, cookie scope and CORS for the console's own sign-in (G6)         | Sign-in flow decided (§9.1, AM2-F3); hosting in TD-009                        |
| 3   | Signal Forms with Spartan controls; TanStack Table with CDK virtual scroll          | AM0-T4 spike                                                                  |
| 4   | Case list, reports queue, audit filters, user names (G2–G5), single-item block (G7) | Not in scope. Only the "Future" artboard m21 exists. Needs backend work first |
| 5   | Shared design tokens and Zod content schemas duplicated from `frontend/`            | TD-009                                                                        |
