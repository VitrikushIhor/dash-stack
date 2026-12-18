# Backlog: Learning moderation console (`admin-moderation`)

Implementation backlog for the Angular moderation console. The work is split into **epics → features (`[FEAT]`) and tech tasks (`[TECH]`)**, following [`templates/`](../templates) and the [card guide](../card-guide.md).

- **Audience:** the implementing agent and the reviewer.
- **Status:** planned. The owner decides when to start. Cards are ordered; take them top to bottom unless a card says otherwise.

---

## 0. Read before taking any card

### 0.1 Sources of truth

| What | Where |
|---|---|
| Architecture, layers, stack, conventions | [`docs/admin-moderation/ARCHITECTURE.md`](../../admin-moderation/ARCHITECTURE.md) |
| Why these choices | [ADR-0013](../../adr/0013-admin-moderation-angular-app.md) |
| Behaviour, roles, operations, errors | [`moderation-ui-logic-map.md`](../../design-system/moderation-ui-logic-map.md) (§ below) |
| Look, copy per error code, interaction and a11y rules | [`moderation/README.md`](../../design-system/moderation/README.md), `moderation/screens/mNN-*.png`, `moderation/source/mNN-*.dc.html` |
| API contract | `backend/schema/learning.graphql` |
| Known shortcuts | [TD-009](../../tech-debt/TD-009-admin-moderation-workspace-integration.md) |

### 0.2 Global rules (apply to every card)

1. **Architecture.** Follow ARCHITECTURE.md §2–§3. Domains never import each other. Use public `index.ts` only. `lint` (Sheriff) must pass.
2. **Modern Angular only.**
   - Use standalone components, `inject()`, `input()`/`output()`/`model()`, `@if`/`@for`, signals, zoneless and OnPush.
   - Use Signal Forms for every form.
   - Do not use NgModules, `@Input()`, constructor injection, `*ngIf`, Reactive Forms or `zone.js`.
   - Follow the official `angular-developer` skill.
3. **State.** One NgRx SignalStore per feature, provided on its route. Writes go through `withMutation`, never directly from components.
4. **API.** Write `.graphql` operations, then run `graphql:generate`. Use typed documents only, no hand-written query strings. Map every backend error code with the design README copy. Never invent copy or features that are not in the logic map. Anything from §11 (G2–G8) is out of scope.
5. **UI.**
   - Use Spartan Helm components (follow the `spartan` skill) and semantic tokens only, never hex values.
   - Every screen must work in Blue, Indigo and Teal, light and dark.
   - Tables use TanStack Table through `shared/ui/data-table`. Lists that can exceed about 100 rows use `shared/ui/virtual-table`.
6. **Accessibility.** Keep the design's semantics: `role="alert"` for errors, `role="status"` for receipts, `aria-busy` while submitting.
   - Cancel comes first and takes initial focus in destructive dialogs.
   - Focus is visible everywhere.
   - Status is never shown by colour alone.
7. **Tests.** Each card adds Vitest specs:
   - model functions;
   - its store, with a fake `GraphqlClient`: success, every mapped error, retry with the same key;
   - its components, with Testing Library by role.
   
   No `any`, no comments that restate the test name.
8. **One card = one PR into `dev`.**
   - Branch name: `feat/admin-moderation-<card-id>`, or `chore/…` for tooling.
   - Use Conventional Commits with scope `admin-moderation`.
   - Use the project `/commit` and `/create-pr` skills.
9. **Verification for every card:**
   ```bash
   pnpm --filter admin-moderation validate   # type-check, lint, format:check, graphql:check, test, build
   ```
   Then open the touched routes in the browser against the local backend, in light and dark at 1440 px and 768 px, and compare them with the artboards. Attach screenshots to the PR.

### 0.3 Decisions already made

- **Placement:** pnpm workspace member next to `frontend/` and `backend/`. CI, Docker, pre-commit and production auth are not wired; see TD-009.
- **Stack:**
  - Angular 22 and Spartan UI 1.x;
  - TanStack Table v9 and CDK virtual scroll;
  - NgRx SignalStore;
  - GraphQL through a thin typed client with codegen, no Apollo.
- **Role discovery:** `myLearningPlatformRole` (AM-B1) is added to the backend before the shell. Do not infer the role from 403 responses.
- **Destructive contrast:** the main app's light `--destructive` (`#EF3826`) gives 3.99:1 with white text, below AA. The fix belongs in `frontend/src/shared/styles/theme.css`, the way #213 fixed `--primary`, and must land before AM7-T1. Do not override the token inside the console.
- **UI text:** English, from the design README. Where the README and the logic map differ in wording, the README wins; it was written later from the logic map.

---

## Epic overview and order

| Epic | Cards | Points | Depends on |
|---|---|---|---|
| AM0 Foundation | AM0-T1, AM0-T2, AM0-T3, AM0-T4 | 9 | Node ≥ 22.22 locally |
| AM1 Shared kernel | AM1-T1, AM1-T2, AM1-T3 | 9 | AM0 |
| AM-B Backend gap | AM-B1 | 2 | — (can run in parallel with AM0) |
| AM2 Shell and access | AM2-F1, AM2-F2, AM2-F3 | 8 | AM1, AM-B1 |
| AM3 Content review | AM3-F1, AM3-F2, AM3-F3 | 11 | AM2 |
| AM4 Lineage moderation | AM4-F1, AM4-F2 | 6 | AM3-F2 |
| AM5 Cases and deletion | AM5-F1, AM5-F2 | 4 | AM2 |
| AM6 Platform administration | AM6-F1, AM6-F2 | 8 | AM2 |
| AM7 Quality | AM7-T1, AM7-T2, AM7-T3 | 7 | all features |

After AM2, epics AM3, AM5 and AM6 can run in parallel. AM4 needs the test review screen it is opened from.

---

# Epic AM0 — Foundation

**Card title:** `[EPIC] Scaffold the admin-moderation Angular App`
**Labels:** `🏔️ Epic`, `🎨 Frontend`, `⚙️ Tech`

### 🏔️ Epic Overview & Business Goal
Create the Angular 22 workspace with Spartan UI, the main app's tokens, lint with domain boundaries, and proof that the risky integrations work, before any feature code.

### 🚫 Out of Scope
CI, Docker, deployment and production auth (TD-009).

---

## `[TECH] AM0-T1 Scaffold Angular 22 Workspace in admin-moderation (3SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
Create the package exactly as described in ARCHITECTURE.md §1–§2 and §11. Follow the `angular-new-app` skill.

### 📌 Prerequisites
- [ ] Local Node upgraded to ≥ 22.22.3 (`nvm install 22`)

### 📋 Acceptance Criteria
- [ ] `admin-moderation/` was created with `ng new admin-moderation`.
  - Flags: `--routing --style=css --prefix=am --ssr=false --ai-config=none --package-manager=pnpm --skip-git --interactive=false`.
  - The app is zoneless (no `zone.js` in polyfills) and has strict TypeScript.
  - Vitest is the unit runner.
  - TypeScript is pinned to `6.0.x` (Angular 22 does not support 7.x).
  - `luxon` 3.x is installed (peer of `@spartan-ng/brain`).
- [ ] `pnpm-workspace.yaml` lists `admin-moderation`. `pnpm install` at the root succeeds and the lockfile is updated.
- [ ] `package.json` has `name: "admin-moderation"`, `engines.node` and the scripts `start`, `build`, `test`, `type-check`, `lint`, `format:check`, `validate`. `.nvmrc` contains `22`.
- [ ] `proxy.conf.json` forwards `/graphql` and `/api` to `http://localhost:8000`, and `ng serve` uses it on port 4200.
- [ ] The local `backend/.env` has `http://localhost:4200` in `CORS_ORIGINS` (as in `.env.example`); otherwise `CsrfOriginGuard` rejects every GraphQL POST with 403. The README of the package says so.
- [ ] Empty folder skeleton with `index.ts` placeholders for `shell/`, `domains/*`, `shared/*` per §2.
- [ ] `pnpm --filter admin-moderation build` and `test` pass.

### 🛠️ Implementation Plan
- [ ] Generate, then remove the sample content.
- [ ] Add the workspace entry, scripts, proxy and `.nvmrc`.
- [ ] Add `README.md` for the package: how to run against the local backend and which seeded staff account to sign in with.

---

## `[TECH] AM0-T2 Add Spartan UI, Tailwind 4 and Shared Design Tokens (2SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📋 Acceptance Criteria
- [ ] `ng g @spartan-ng/cli:init` has run. Helm components live under `src/app/shared/ui/helm/` with import alias `@spartan-ng/helm/*`. `components.json` is committed.
- [ ] `styles.css` imports Tailwind, the Spartan preset, `tw-animate-css` and the main app's `theme.css` and `palettes.css` (relative import, TD-009). There are no duplicated token values.
- [ ] Helm components from the design README's list are added: sidebar, breadcrumb, button, badge, card, alert, alert-dialog, dialog, input, textarea, select, checkbox, radio-group, toggle-group, tabs, accordion, table, skeleton, sonner, tooltip, sheet, field.
- [ ] A temporary demo route shows a Card, Button variants and Badges.
  - In Blue/Indigo/Teal × light/dark it matches the main app's colours.
  - The route is removed in AM2-F1.
- [ ] `@ng-icons/core` and `@ng-icons/lucide` are installed and registered with `provideIcons`.

---

## `[TECH] AM0-T3 Configure Lint, Format and Domain Boundaries With Sheriff (2SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📋 Acceptance Criteria
- [ ] `angular-eslint` 22 flat config, plus Prettier with the repo's style (single quotes, no semicolons, as in `frontend`).
- [ ] `sheriff.config.ts` tags and `depRules` implement ARCHITECTURE.md §3. `@softarc/sheriff/dependency-rule` and `@softarc/sheriff/deep-import` are errors.
- [ ] Lint rules ban `zone.js`, `@angular/forms` reactive APIs (`FormControl`, `FormGroup`, `FormBuilder`) and the `@Input()`/`@Output()` decorators.
- [ ] A throwaway fixture proves a cross-domain import fails lint. Remove the fixture before merging.

---

## `[TECH] AM0-T4 Spike Signal Forms With Spartan Controls and Virtualised TanStack Table (2SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`, `🔬 Spike`

### ⚙️ Technical Goal & Context
Two integrations in ADR-0013 are unverified. Prove them before feature cards depend on them.

### 📋 Acceptance Criteria
- [ ] **Signal Forms.** A sample form with Signal Forms and `[formField]` on:
  - `hlmInput`, `hlmTextarea`;
  - Spartan checkbox, select and radio-group / toggle-group.
  
  Validation messages appear through `hlmFieldError`. Record which controls work natively and which need a `FormValueControl` wrapper.
- [ ] **Virtualised table.** A TanStack Table v9 (`injectTable`) with 5,000 generated rows, rendered through `cdk-virtual-scroll-viewport`:
  - the header is sticky;
  - `aria-rowcount` and `aria-rowindex` are set;
  - keyboard focus reaches row actions.
- [ ] Findings are added to ARCHITECTURE.md §7 (and to ADR-0013's Consequences if a decision changes). The spike code is deleted, or moved into `shared/ui` if it is production-quality.

---

# Epic AM1 — Shared kernel

**Card title:** `[EPIC] Build the admin-moderation Shared API, State and UI Kernel`

## `[TECH] AM1-T1 Add GraphQL Codegen and Typed GraphQL Client (3SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📋 Acceptance Criteria
- [ ] `codegen.ts` and the scripts `graphql:generate` / `graphql:check` work as described in ARCHITECTURE.md §5.1. The generated file is committed and `graphql:check` is part of `validate`.
- [ ] `GraphqlClient.request()` and `gqlResource()` follow §5.2:
  - partial data with errors is a failure;
  - errors map to `ApiError` with the backend code;
  - the request is skipped when the variables are `undefined`.
- [ ] `error-codes.ts` contains every code from the design README as a `const` map plus a union type.
- [ ] The auth interceptor follows §5.3:
  - one refresh on `UNAUTHORIZED`, then the request is replayed;
  - parallel `UNAUTHORIZED` responses share a single refresh call;
  - a 35 s timeout per request;
  - if the refresh fails, the stores are cleared and the app navigates to `/sign-in?returnUrl=<current path>`;
  - requests to `/api/auth/*` are never refreshed or replayed;
  - role codes are forwarded to the access port.
- [ ] Specs use `HttpTestingController`: success, GraphQL error, partial data, network error, timeout, refresh-and-replay, two parallel requests with one refresh, refresh failure, a 401 from `/api/auth/login` that is not refreshed.

## `[TECH] AM1-T2 Add SignalStore Features for Request Status, Mutations and Cursor Pages (3SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📋 Acceptance Criteria
- [ ] `withRequestStatus`, `withMutation` and `withCursorPagination` match ARCHITECTURE.md §6.
- [ ] `withMutation`:
  - uses `exhaustMap`, so a double call does not fire twice;
  - keys the idempotency key to the submitted values: the same key on `retry()` and after the dialog is reopened with unchanged values, a new key after a value changes or after success;
  - exposes `receipt`, `error`, `status`.
- [ ] `reasonRules` and the shared Signal Forms validators (`reason`, `entityId`, `typedConfirmation`, `acknowledge`) exist with table-driven specs. Boundary cases: 7, 8, 500, 501 characters, whitespace-only input, trimming.
- [ ] Store-feature specs run with a fake `GraphqlClient`.

## `[TECH] AM1-T3 Build Shared UI Kit for Receipts, Reasons, Confirmations and States (3SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### 📋 Acceptance Criteria
- [ ] Shared components:
  - `copy-id` (monospace, truncated, copies the full ID, toast);
  - `reason-field` (textarea, counter, error under the field);
  - `confirm-dialog` (Alert Dialog: Cancel first with initial focus, destructive variant, submitting state with `aria-busy`);
  - `receipt-card` (`role="status"`, key/value rows, "Copy details");
  - `state-panel` (title, detail, optional action; used for denied, not-found, self-moderation and network-error states);
  - review and table skeletons.
- [ ] `data-table` and `virtual-table` wrappers from the AM0-T4 findings, with caption and `th scope`.
- [ ] Every component matches `m20` and the dialog and receipt artboards, and has Testing Library specs for its states.

---

# Epic AM-B — Backend gap

## `[FEAT] AM-B1 Add myLearningPlatformRole Query (2SP)`
**Labels:** `✨ Feature`, `🛠️ Backend`

### 🎯 User Story / Goal
As a **staff member opening the console**, I want **the console to know my platform role on load**, so that **I see only the sections I can use, without trial-and-error 403s** (logic map §11 G1).

### ⚙️ Requirements
- GraphQL query `myLearningPlatformRole: LearningPlatformRole` (nullable; `null` when the signed-in user has no role). It requires an authenticated user and returns `UNAUTHORIZED` without a session (the code every guarded learning operation uses).
- Query use case `GetMyLearningPlatformRoleQuery` in `application/use-cases/platform-administration`. It reads through the existing role repository port and returns a read model, not the entity.
- Not audited (it is a self-read).
- Export the SDL (`learning:schema`) and update `backend/schema/learning.graphql`.

### 📋 Acceptance Criteria
- [ ] Unit spec for the use case: role, no role.
- [ ] Integration test through GraphQL:
  - each of the three roles;
  - no role;
  - anonymous → `UNAUTHORIZED`.
- [ ] Backend `validate` and `test:integration` pass. `frontend` `graphql:check` stays green.

---

# Epic AM2 — Shell and access

## `[FEAT] AM2-F1 Build Console Layout With Role-Based Sidebar and Breadcrumbs (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m01–m03, m22 · **Spec:** §2, design README "Shell and navigation"

### 📋 Acceptance Criteria
- [ ] Sidebar:
  - shield tile and "Dash Stack · Learning moderation";
  - groups Content / Cases / Administration, with items filtered by `AccessStore` capabilities; hidden items are removed;
  - footer shows the signed-in account with a role badge, and its menu has "Sign out" (wired in AM2-F3).
- [ ] Header: sidebar toggle, breadcrumb from route data with `aria-current="page"`, and a theme plus palette control (`ThemeStore`, persisted).
- [ ] At 768 px the sidebar is an off-canvas sheet that opens from the header toggle (m22).
- [ ] Lazy route skeleton for all routes in ARCHITECTURE.md §4, with `canMatch` capability guards. Pages are placeholders until their cards land.
- [ ] Specs:
  - navigation items per role (Moderator, Senior, Admin);
  - breadcrumb trail for a nested route.

## `[FEAT] AM2-F2 Load Staff Role on Startup and Handle Access Loss (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m20 · **Spec:** §1, §8.3

### 📌 Prerequisites
- [ ] AM-B1 merged

### 📋 Acceptance Criteria
- [ ] `provideAppInitializer` loads `myLearningPlatformRole` into `AccessStore`:
  - `null` → `/denied` ("Access denied · Your account doesn't have a moderation role…" plus "Back to Dash Stack");
  - no session → `/sign-in?returnUrl=<requested path>` (the page itself lands in AM2-F3; until then the route is a placeholder).
- [ ] A mid-session role error causes the following:
  1. the role is re-read;
  2. navigation recomputes;
  3. the current privileged route is closed: the guard re-runs and redirects to `/`;
  4. the banner "Your moderation access changed. Some sections are no longer available." is shown;
  5. the session is kept.
- [ ] Self-moderation codes do **not** trigger access loss.
- [ ] Specs: startup per role, no role, access loss mid-flow (the store is destroyed and the banner is shown).

## `[FEAT] AM2-F3 Add Console Sign-in Page and Sign-out (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** none (built from the system; design README "Sign-in") · **Spec:** ARCHITECTURE.md §9.1

### 🎯 User Story / Goal
As a **staff member**, I want **to sign in to the moderation console directly**, so that **I don't have to go through the main app first**.

### 📌 Prerequisites
- [ ] AM2-F2 merged

### 📋 Acceptance Criteria
- [ ] `/sign-in` is public and follows the design README "Sign-in": a centred card with the shield tile, "Dash Stack · Learning moderation", Email, Password, "Sign in", and "Forgot password?" to the main app's `/forgot-password`.
- [ ] Email and password only, via `POST /api/auth/login`. No OAuth, no sign-up.
- [ ] Validation is inline under each field: "Enter a valid email address." and "Enter your password." The password is not trimmed.
- [ ] Submitting:
  - the button shows "Signing in…" with `aria-busy`, the form is locked and a double submit is ignored;
  - on success the role is loaded (AM2-F2): a role goes to the safe `returnUrl` or `/`, no role goes to `/denied`.
- [ ] Each failure shows its README copy with `role="alert"`, keeps the email and clears the password: `401`, `403` not verified, `429`, network failure or timeout.
- [ ] `returnUrl` accepts only internal paths (§9.1). External, protocol-relative (`//host`) and `/sign-in` values fall back to `/`.
- [ ] A signed-in user who opens `/sign-in` is sent to `/`.
- [ ] "Sign out" in the sidebar footer menu calls `POST /api/auth/logout`, clears every store and goes to `/sign-in`. A failed call shows "Couldn't sign out. Try again." and keeps the session.
- [ ] The `/denied` page also offers "Sign out", so a user without a role can switch accounts.
- [ ] The page works in Blue / Indigo / Teal × light / dark at 1440 px and 768 px, and focus starts in the Email field.
- [ ] Specs (Testing Library + `HttpTestingController`):
  - success with a role and with a return URL;
  - success without a role → `/denied`;
  - each error state;
  - an unsafe `returnUrl` falls back to `/`;
  - sign-out success and failure.

---

# Epic AM3 — Content review

## `[FEAT] AM3-F1 Find Content by Link or ID (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m01–m03 · **Spec:** §3

### 📋 Acceptance Criteria
- [ ] The field accepts the three link shapes from §3, or a bare ID together with the Test / Topic toggle (`hlm-toggle-group`). The ID limit is 128.
  - The parser is a pure function in `content-review/model` with table-driven specs, including links from another host, trailing slashes and query strings.
  - An exercise link opens the topic with that exercise highlighted.
- [ ] Optional Review reason with hint and counter. If filled it must be 8–500 characters, otherwise "Reason must be 8 to 500 characters." (m03).
- [ ] "Open review" navigates to `/tests/:id` or `/topics/:id`. The reason travels in navigation state, never in the URL.
- [ ] "Where to find a link" help and "Recently opened": up to 10 items, `localStorage` only, with a clear action.

## `[FEAT] AM3-F2 Review a Published Test Read-Only (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m04, m05 · **Spec:** §4

### 📋 Acceptance Criteria
- [ ] `reviewLearningTest` runs through `gqlResource`, and the content is validated with Zod.
- [ ] The resource variables read only `testId` and the submitted reason. Typing in the reason field does not send a request; a spec proves one open of the page sends exactly one review request (each one is an audit event).
- [ ] Header:
  - title;
  - Public/Unlisted/Private, `Version N` and Restricted badges;
  - `copy-id`;
  - the audit banner "Your review is recorded in the audit log."
- [ ] Read-only renderers in `ui/` for groups (title, instruction, shared text) and all 5 question types, with the correct answers marked and explanations. Rich text uses safe rendering: the allow-list matches the main app and there is no raw `innerHTML` from content.
- [ ] Images load through the moderation media endpoint and show loading and unavailable states.
- [ ] Actions by capability: "Preview lineage block" (link to `/tests/:id/lineage`) and "Permanently delete" (link to `/deletion` with the target prefilled).
- [ ] States (m05):
  - Private for Moderator or Senior;
  - Admin without a reason: an inline reason field and "Review with reason";
  - not found or not reviewable;
  - self-moderation.
- [ ] `@defer` the question renderers, with a skeleton.

## `[FEAT] AM3-F3 Review a Published Topic With Materials and Exercises (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m06, m07 · **Spec:** §5

### 📋 Acceptance Criteria
- [ ] `reviewLearningTopic`. Tabs: Materials / Exercises (N).
- [ ] Materials render headings, paragraphs, lists, quotes, links and figures with captions, using the media states from AM3-F2.
- [ ] Exercises are an accordion (`aria-expanded`). Each one reuses the AM3-F2 test renderers from `ui/`, with a Restricted badge and a "Preview lineage block" action per exercise (Senior and Admin).
- [ ] The highlighted exercise from an exercise link is opened and scrolled into view.
- [ ] "Permanently delete topic" (Admin) plus the AM3-F2 states and `SELF_MODERATION_TOPIC_REVIEW`.

---

# Epic AM4 — Lineage moderation

## `[FEAT] AM4-F1 Preview Lineage Block Impact With Cursor Pages (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m08, m09 · **Spec:** §6

### 📋 Acceptance Criteria
- [ ] `LineageBlockStore` with `withCursorPagination` (`first` 20, max 50).
  - Summary: "N tests will be blocked", then either "M shown · more on next pages" or "M shown · K hidden".
  - K is computed only after the last page.
- [ ] Table via `virtual-table`: Title, Test ID, Author ID, Visibility, Status. "Load more" button.
- [ ] An empty page with `hasNextPage` is handled: the UI shows "Load more" and no empty state.
- [ ] `blockedTestCount > 0` shows the warning and disables "Block lineage…".
- [ ] A changed `scopeRevision` shows a banner with Refresh, which resets to page 1.
- [ ] Errors: Senior required, self-owned, self-case, private anchor needs a reason (inline field).

## `[FEAT] AM4-F2 Block a Lineage With Confirmation and Receipt (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m10–m12 · **Spec:** §7, §9

### 📋 Acceptance Criteria
- [ ] Dialog:
  - impact text with N;
  - Reason (8–500);
  - the checkbox "I understand this blocks N tests";
  - Cancel / Block lineage, where Block is disabled until the reason is valid and the box is checked.
- [ ] `blockLearningTestLineage` runs through `withMutation`. It sends `expectedScopeRevision`, the confirmation constant and the idempotency key.
- [ ] Error handling:
  - a network failure → Retry with the same key;
  - scope or membership changed → "Refresh preview", keeping the typed reason;
  - already blocked, self-owned or self-case, role required → mapped states (m11).
- [ ] Receipt (m12):
  - a large Case ID with copy and a "keep it" note;
  - affected tests, root lineage and scope revision;
  - "Resolve this case later…", which links to `/cases/resolve?caseId=…`;
  - Copy details and a toast.

---

# Epic AM5 — Cases and deletion

## `[FEAT] AM5-F1 Resolve a Moderation Case by ID (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m13, m14 · **Spec:** §8.1

### 📋 Acceptance Criteria
- [ ] Form: Case ID (prefilled from `?caseId`) and Reason, then the confirm dialog with the §8.1 text.
- [ ] Receipt: state, closed at, "evidence kept until" and the lifted test and topic counts.
- [ ] Every §8.1 error code is mapped (m14). Retry uses the same key.

## `[FEAT] AM5-F2 Permanently Delete a Test or Topic (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m15, m16 · **Spec:** §8.2

### 📋 Acceptance Criteria
- [ ] Danger-zone card with:
  - the Test / Topic toggle;
  - Target ID (prefilled from review actions);
  - Reason;
  - "Type DELETE to confirm".
  
  The destructive button stays disabled until DELETE is typed and the reason is valid.
- [ ] Receipt: deleted at, purged tests and deleted attempts.
- [ ] Errors are mapped (m16): under moderation, kept as evidence, pinned in topic, self-owned, admin required, not found.

---

# Epic AM6 — Platform administration

## `[FEAT] AM6-F1 Manage Platform Roles (5SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m17, m18 · **Spec:** §10.1–10.3

### 📋 Acceptance Criteria
- [ ] Roles table (`virtual-table`, page size 50, max 100), with "Load more":
  - User ID with copy and a "You" marker;
  - Role badge;
  - row actions "Change role…" and "Revoke…".
  
  `revision` is kept per row but not shown as a column.
- [ ] "Assign role…" dialog: User ID (≤128), Role select, Reason.
  - Granting `PLATFORM_ADMIN` shows the admin warning.
  - Confirmation copy follows §10.2.
- [ ] Revoke dialog. When an admin revokes their own role, the dialog adds a warning. On success, AM2-F2 access loss runs.
- [ ] Receipts: changed / "No change: the user already has this role." The row is updated in the store without a full reload.
- [ ] Errors are mapped:
  - revision conflict → Reload;
  - last admin;
  - target not found;
  - invalid change;
  - invalid revocation;
  - admin required.

## `[FEAT] AM6-F2 Browse the Audit Log (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend` · **Artboards:** m19 · **Spec:** §10.4

### 📋 Acceptance Criteria
- [ ] Audit table (`virtual-table`, newest first, page size 50, max 100), with "Load more":
  - When: local time plus relative time;
  - Action label from the §10.4 table;
  - Actor: User id / "System (bootstrap)";
  - Target kind plus ID with copy. `TEST`/`TOPIC` targets link to their review route;
  - Reason: system values shown grey as "Public content review" / "Public lineage preview";
  - Kept until.
- [ ] "Resolve case…" on `MODERATION_CASE` targets and on `MODERATION_LINEAGE_BLOCKED` rows that carry a case ID.
- [ ] Unknown `action` values fall back to the raw code without crashing. This has a spec.

---

# Epic AM7 — Quality

## `[TECH] AM7-T1 Accessibility and 768 px Pass (2SP)`
- Run a keyboard-only walkthrough of every route and dialog:
  - focus order is logical;
  - focus returns after dialogs;
  - initial focus is on Cancel in destructive dialogs.
- Confirm the main app's `--destructive` fix has landed (§0.3).
- Check contrast in all six theme and palette combinations and compare with m22 at 768 px. Fix or document every difference in the PR.

## `[TECH] AM7-T2 Add Playwright E2E Smoke per Role (3SP)`
- Seed script or fixture for staff accounts: Moderator, Senior, Admin, a no-role user, and content owned by someone else.
- Flows:
  - find → review;
  - preview → block → resolve case;
  - purge after the evidence period, with a DB time shift for the 30-day rule;
  - assign and revoke a role;
  - audit shows the events;
  - access denied;
  - access lost mid-session.

## `[TECH] AM7-T3 Add Moderation Console Epic to the Manual Browser Test Plan (2SP)`
- New `docs/testing/manual-browser/EPIC-11-moderation-console.md` in the existing case format, covering §3–§10 and the m20 states, with P0/P1/P2 priorities. Update the README totals.
