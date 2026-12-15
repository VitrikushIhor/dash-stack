# Backlog: Learning and app sidebar redesign

Implementation backlog for the design handoff in [`docs/design-system/redesign/`](../../design-system/redesign/README.md). The work is split into **epics → features (`[FEAT]`) and tech tasks (`[TECH]`)**, following [`templates/`](../templates) and the [card guide](../card-guide.md).

- **Audience:** the implementing agent and the reviewer.
- **Status:** ready for implementation. Cards are ordered. Take them top to bottom unless a card says otherwise.

---

## 0. Read before taking any card

### 0.1 Sources of truth

| What | Where |
|---|---|
| Token mapping (hex → Tailwind token), radii, control height | [`redesign/README.md`](../../design-system/redesign/README.md) |
| Per-screen spec: Shows / Changes / Keep | [`redesign/learning.md`](../../design-system/redesign/learning.md) §1–8 |
| Sidebar spec | [`redesign/sidebar.md`](../../design-system/redesign/sidebar.md) |
| Pixel reference | `redesign/screens/*.png` (look) and `redesign/source/*.dc.html` (exact spacing, sizes, `aria-*`) |
| What is logic and must not change | [`ui-logic-map.md`](../../design-system/ui-logic-map.md) §9 |
| Browser regression plan | [`docs/testing/manual-browser/`](../../testing/manual-browser/README.md) (E05–E09, E10) |

### 0.2 Global rules (apply to every card)

1. **UI only.** Change `ui/` folders, `views/*/ui`, `widgets/*/ui` and `app/**/layout.tsx`. Do **not** change `model/`, `api/`, `*.schema.ts`, `*.action.ts`, `*.store.ts`, domain `use-*.ts` hooks, `route-access.ts`, `routes.ts`, GraphQL operations or the backend. The one exception is the header-navigation state hook in R1-T1. If a card seems to need any other logic change, stop and report it.
2. **Tokens only.** Never copy hex values from the mockups. Use the mapping table in `redesign/README.md`. Every screen must work with the Blue, Indigo and Teal palettes and in dark mode.
3. **FSD.** Respect `app → views → widgets → features → entities → shared`. Do not import across slices of the same layer. Import through `index.ts` / `server.ts` only. Shared Learning presentation primitives go to `entities/learning/ui` (exported from `entities/learning/index.ts`). Cross-domain primitives go to `shared/ui`.
4. **Copy.** Keep the current UI copy, button names and `aria-*` labels. Where a mockup shows different wording for an **existing** element, the code wins (see §0.3). New static helper text from the mockups (e.g. "2–10 options.") may be added only if it states an existing rule and adds no behavior.
5. **Styling.** Use `cn()` and Tailwind classes. No new `.css` files. Use shadcn parts from `shared/ui/core`. Radii: cards `rounded-xl`, controls `rounded-md`, alerts and tab lists `rounded-lg`, pills `rounded-full`. Controls are `h-9`.
6. **Accessibility.** Keep the semantics: `fieldset`/`legend`, `radiogroup`, `role='alert'`, `aria-busy`, `aria-current`, `aria-disabled`, focus management in dialogs. Visible focus (`ring`) on every interactive element. Colour is never the only signal: pills keep their text.
7. **Tests.** Existing unit, RTL and E2E tests must keep passing **without changing their queries**. If a test fails because of markup, fix the markup, not the test. Exception: a test that asserts a CSS class or DOM structure the design intentionally changed may be updated; explain why in the PR. Add RTL tests for new presentational branches (e.g. pill colour variant by level).
8. **One card = one PR** into `dev`. Branch name `feat/redesign-<card-id>` or `refactor/redesign-<card-id>`. Conventional Commits. Use the project `/commit` and `/create-pr` skills.
9. **Verification for every card:**
   ```bash
   pnpm --filter frontend type-check
   pnpm --filter frontend lint
   pnpm --filter frontend lint:fsd
   pnpm --filter frontend format:check
   pnpm --filter frontend test
   pnpm --filter frontend build
   ```
   Then open each touched route in the browser (light and dark, 1440 px and 375 px) and compare with the PNG. Attach before and after screenshots to the PR.

### 0.3 Known copy differences (keep the code version)

| Element | Mockup | Keep (code) | Why |
|---|---|---|---|
| Visibility apply button (test and topic editor) | "Set visibility" | "Change visibility" (the select keeps `aria-label='Set visibility'`) | E2E `learning-critical-flows.spec.ts` and the test plan use it |
| Copy-source row button in "Add an exercise" | "Add exercise" | "Copy to topic" | E2E uses it. It also differs from the "Add exercise" button that opens the picker |
| Topic publish button | "Publish topic" | "Publish saved version" (section heading stays "Publish topic") | E2E uses it |
| Open error alert | "We couldn't open this test." | "The test could not be opened." | Comes from model code |
| Expired result description | "Results are kept for a limited time after submission." | current text from `learning-result-content.tsx` | Comes from view code; keep it |
| Draft conflict banner body | "Someone saved this topic in another tab or session." | "Your local edits are still here. Load the latest draft only if you want to discard them." | Current text is more accurate |
| Gap prompt hint | "Start a line with "- " for a bullet…" | do **not** add | Describes markdown shortcuts that do not exist |

### 0.4 Decisions already made

- **Learning page frame:** Learning pages get the **top header** from the Learning mockups (brand "Dash Stack", nav Decks / Tests / Topics, theme switch, user menu or "Sign in"). Learning does **not** move into the sidebar layout: guests use Learning, and `(dashboard)` requires an organization. The sidebar mockup's "Learning → Tests" content area is illustrative only.
- **"Decks" link** in the Learning header points to `ROUTES.vocabCatalog`, which works for guests and signed-in users.
- **"Edit topic" on the topic page (learning.md §5)** is out of scope: `OpenedLearningTopic` does not say whether the viewer is the author. See R6-T3.
- **Moderation UI** is not part of this backlog.
- **On hold until the redesign is finished:** R6-T1 (Blue palette contrast) and R6-T3 ("Edit topic" link). Do not start them, and do not work around them in other cards. The product owner decides after R6-T2.

---

## Epic overview and order

| Epic | Cards | Points | Depends on |
|---|---|---|---|
| R1 App shell and navigation | R1-T1, R1-F1, R1-F2, R1-F3, R1-F4 | 10 | — |
| R2 Learning foundations and discovery | R2-T1, R2-F1, R2-F2 | 7 | R1-F1 |
| R3 Learning study: player, result, topic | R3-F1 … R3-F5 | 13 | R2-T1 |
| R4 Learning authoring: test and topic editors | R4-F1 … R4-F6 | 16 | R2-T1 |
| R5 Shared states, dialogs, skeletons | R5-F1, R5-F2, R5-F3 | 6 | R3, R4 |
| R6 Quality, tokens and follow-ups | R6-T2 (R6-T1, R6-T3 **on hold**) | 2 (+3 on hold) | all |

R3 and R4 can run in parallel after R2-T1. Inside an epic, follow card order.

---

# Epic R1 — App shell and navigation

**Card title:** `[EPIC] Redesign App Shell: Learning Top Header and App Sidebar`
**Labels:** `🏔️ Epic`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Give Learning a proper page frame with navigation to Decks, Tests and Topics, for guests and signed-in users. Restructure the app sidebar (`(dashboard)`) so Vocabulary and Learning are reachable from it and the demo entries are gone.

### 🎯 Key Goals (In-Scope)
- [ ] One reusable top header widget used by Vocabulary (unchanged look) and Learning (new nav).
- [ ] `app/learning/layout.tsx` renders the header for every Learning route.
- [ ] Sidebar groups Study / Workspace / Account, Learning links, due badge on "My decks", `NavUser` in the footer.

### 🚫 Out of Scope
- Moving Learning or Vocabulary into `AuthenticatedLayout`.
- Changing `collapsible` / `variant` behaviour, the Theme Settings drawer or routes.

### 🧩 Story & Task Decomposition
- [ ] `[TECH] R1-T1 Extract Reusable Site Header From Vocabulary Header (2SP)`
- [ ] `[FEAT] R1-F1 Add Top Header Layout to Learning Routes (2SP)`
- [ ] `[FEAT] R1-F2 Restructure Sidebar Navigation Groups With Learning Links (3SP)`
- [ ] `[FEAT] R1-F3 Restyle Sidebar States and Add NavUser Footer (2SP)`
- [ ] `[TECH] R1-F4 Add Learning Metadata Template and Robots Rules (1SP)`

### 📚 Specifications & Architecture References
- `docs/design-system/redesign/sidebar.md`, `screens/sidebar-0*.png`, `screens/learning-01-catalog.png` (header)

---

## `[TECH] R1-T1 Extract Reusable Site Header From Vocabulary Header (2SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
`widgets/vocabulary-header` hardcodes the Vocabulary nav (Catalog, My decks, Create deck), the brand and the mobile sheet title. Learning needs the same header with different nav items. Widgets cannot import each other, and the user menu depends on `features/auth`, so it cannot move down to `entities`. Generalize the widget instead of duplicating it.

### 📌 Prerequisites
- [ ] None

### 📋 Acceptance Criteria
- [ ] A widget `widgets/site-header` exports `SiteHeader` with props: `user: User | null`, `brand: { label: string; href: string }`, `navLabel: string` (nav `aria-label`), `mobileMenuTitle: string`, `items: SiteHeaderNavItem[]`.
- [ ] `SiteHeaderNavItem = { label; href; match: (pathname, searchParams) => boolean; requiresUser?: boolean }`.
- [ ] `VocabularyHeader` keeps its public API (`{ user }`) and becomes a thin wrapper that passes today's items, `navLabel='Vocabulary navigation'` and `mobileMenuTitle='Vocabulary'`.
- [ ] Vocabulary pages look and behave **exactly** as before: the same links, `aria-current` logic (including `?create-deck=true` → "Create deck" active), guest "Sign in" button and mobile sheet.
- [ ] All existing tests in `widgets/vocabulary-header/ui/*.test.tsx` and `app/(vocab)/layout.test.tsx` pass unchanged, or are moved to the new widget with the same assertions.
- [ ] `lint:fsd` passes. No widget-to-widget imports.

### 🛠️ Implementation Plan
- [ ] Create `widgets/site-header/{index.ts,ui/,model/}`. Move the user menu, header actions, mobile menu and navigation into it and parameterize them by `items`.
- [ ] Replace `use-vocabulary-navigation-state` with a generic `use-site-header-active-item(items)` that runs each item's `match` against `usePathname()` / `useSearchParams()`. This is the only allowed `use-*.ts` change in the backlog: it is UI-navigation state, not domain logic.
- [ ] Re-implement `VocabularyHeader` on top of `SiteHeader`. Keep its export path.
- [ ] Brand: when `user` is null, render the brand link. When `user` is set, keep today's layout (user menu on the left) for Vocabulary. The Learning brand placement is handled in R1-F1.

### 📚 Tech Details & References
- **Target Files:** `widgets/vocabulary-header/**`, new `widgets/site-header/**`
- **Spec:** `ui-logic-map.md` §6 (Vocabulary header)

---

## `[FEAT] R1-F1 Add Top Header Layout to Learning Routes (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **learner or author**, I want **a persistent header on every Learning page with links to Decks, Tests and Topics**, so that **I can move between areas without typing URLs**.

### 📌 Prerequisites
- [ ] R1-T1 merged

### ⚙️ Requirements
- New `app/learning/layout.tsx` (routing layer only): loads the user with `getCurrentUser()` from `@/entities/user/server` and renders `SiteHeader` above `children`, inside a wrapper `min-h-svh bg-muted/40`.
- Header per mockup `learning-01-catalog.dc.html`: 64 px high, content `max-w-7xl` (1280 px) with `px-8`. On the left the logo (`LogoIcon`) and "Dash Stack" (link to `ROUTES.learningTests`). Nav `aria-label='Main navigation'`. On the right the theme toggle and user menu (avatar + first name), or **Sign in** for guests.
- Nav items:
  - **Decks** → `ROUTES.vocabCatalog`, active on `/vocab/*`;
  - **Tests** → `ROUTES.learningTests`, active on `/learning/tests*` and `/learning/results*`;
  - **Topics** → `ROUTES.learningTopics`, active on `/learning/topics*`.
- Active item: `bg-primary/10 text-primary font-semibold`. Inactive items: `text-muted-foreground font-medium`, hover `bg-accent`.
- Below `md`: the nav collapses into the mobile sheet (title "Learning").
- Page `<main>` elements inside Learning views keep their own `main`. Make sure there is exactly one `main` landmark per page: the layout must not add a second one.

### 📋 Acceptance Criteria
- [ ] Every Learning route (`/learning/tests`, `/tests/mine`, `/tests/new`, `/tests/[id]`, `/tests/[id]/edit`, `/results/[id]`, `/topics`, `/topics/mine`, `/topics/new`, `/topics/[id]`, `/topics/[id]/edit`, `/topics/[id]/exercises/[testId]`) shows the header.
- [ ] Guest: "Sign in" visible, no user menu. Signed-in: user menu with Profile/Settings/Sign out.
- [ ] `aria-current='page'` on exactly one nav item matching the route.
- [ ] `app/learning/error.tsx` still renders inside the frame.
- [ ] The leave-page guards (unsaved editor, guest result) still trigger when clicking header links. They are in-app navigations and go through the existing navigation-warning hook. Verify manually.
- [ ] Light and dark, Blue/Indigo/Teal: header uses tokens only.

### 🛠️ Technical Tasks
- [ ] Add `app/learning/layout.tsx`.
- [ ] Add a `learningHeaderItems` config next to the layout (or in `views/learning`). No new route constants.
- [ ] RTL test: active item per pathname; guest vs user rendering.

### 📚 Tech Details & References
- **Mockup:** `screens/learning-01-catalog.png` (header strip), `source/learning-01-catalog.dc.html` lines 16–36

---

## `[FEAT] R1-F2 Restructure Sidebar Navigation Groups With Learning Links (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **signed-in workspace member**, I want **the sidebar to group study and workspace areas and include Learning**, so that **all product areas are one click away**.

### 📌 Prerequisites
- [ ] None (independent of R1-T1/F1)

### ⚙️ Requirements (`sidebar.md` → Structure)
- Groups and items in `widgets/layout/ui/data/sidebar-data.ts`:
  - **Study**
    - Vocabulary (collapsible, icon `BookOpen`): My decks (badge `dueBadge`), Catalog, Create deck (`` `${ROUTES.vocabDecks}?create-deck=true` ``, built the same way as in `vocabulary-navigation.tsx`)
    - Learning (collapsible, `GraduationCap`): Tests, My tests, Topics, My topics (`ROUTES.learningTests`, `learningTestsMine`, `learningTopics`, `learningTopicsMine`)
  - **Workspace**: Organizations, Tasks, Calendar (Tasks and Calendar only with `slug`, as today)
  - **Account**: Settings
- Remove the demo group "Pages → Auth" (Sign In, Sign Up, Forgot Password, OTP).
- `types.ts`: sub-items already accept `badge`. Keep the types unless TypeScript requires a change.

### 📋 Acceptance Criteria
- [ ] Sidebar shows exactly the groups and items above, in this order.
- [ ] The due count badge renders on "My decks" (expanded and in the icon-mode dropdown).
- [ ] No hardcoded URLs: all from `ROUTES`.
- [ ] Organization-less behaviour for Tasks/Calendar unchanged.
- [ ] Existing sidebar tests updated only where they asserted the removed demo group or old group titles.

### 🛠️ Technical Tasks
- [ ] Update `sidebar-data.ts`.
- [ ] Check `nav-group.tsx` renders sub-item badges in both expanded and `SidebarMenuCollapsedDropdown`.
- [ ] RTL test for group titles and Learning items.

### 📚 Tech Details & References
- **Target Files:** `widgets/layout/ui/data/sidebar-data.ts`, `widgets/layout/ui/nav-group.tsx`, `widgets/layout/ui/types.ts`

---

## `[FEAT] R1-F3 Restyle Sidebar States and Add NavUser Footer (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **signed-in user**, I want **clear active states and my account in the sidebar footer**, so that **I always see where I am and can reach my account menu**.

### 📌 Prerequisites
- [ ] R1-F2 merged

### ⚙️ Requirements (`sidebar.md` → States, Tokens)
- `SidebarFooter` renders `NavUser` (avatar, name, email, `ChevronsUpDown`, account menu).
- Item hover and active: `bg-sidebar-accent text-sidebar-accent-foreground`. Active: `font-medium`/`font-semibold`.
- Active item icon `text-sidebar-primary`. A collapsible parent with an active child also gets the primary icon colour.
- Collapsible: chevron rotates 90° when open. `SidebarMenuSub` keeps the left rail `border-sidebar-border`.
- Icon mode: 3 rem rail, centered icons, group labels replaced by a divider, collapsible parents open `SidebarMenuCollapsedDropdown`, tooltips with the item title.
- Header: team switcher logo tile `bg-sidebar-primary text-sidebar-primary-foreground`.
- Focus `ring-sidebar-ring`. No hex values anywhere in `widgets/layout`.

### 📋 Acceptance Criteria
- [ ] Matches `sidebar-01` (light, Blue), `sidebar-02` (dark, Indigo) and `sidebar-03` (icon mode, Teal) when those palettes are selected in the Theme Settings drawer.
- [ ] Keyboard: Tab reaches every item; Enter/Space toggles collapsibles; focus ring visible.
- [ ] `NavUser` menu actions work (sign out ends the session).

### 🛠️ Technical Tasks
- [ ] `app-sidebar.tsx`: render `<NavUser />` in `SidebarFooter`.
- [ ] `nav-group.tsx`: active-parent detection (any sub-item active) → icon colour, open by default.
- [ ] Visual check of all three states.

### 📚 Tech Details & References
- **Target Files:** `widgets/layout/ui/app-sidebar.tsx`, `nav-group.tsx`, `nav-user.tsx`; `shared/ui/core/sidebar.tsx` (read only unless a token class is missing)

---

## `[TECH] R1-F4 Add Learning Metadata Template and Robots Rules (1SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
Learning pages export only a bare `title`. There is no title template, no description and no robots rule, so private pages (`/mine`, `/new`, `/edit`, `/results`) may be indexed. The Vocabulary layout already sets a title template, description, Open Graph and robots. Do the same for Learning in the routing layer only.

### 📌 Prerequisites
- [ ] R1-F1 merged (`app/learning/layout.tsx` exists)

### 📋 Acceptance Criteria
- [ ] `app/learning/layout.tsx` exports `metadata` with `title: { default: 'Learning | Dash Stack', template: '%s | Dash Stack' }`, a description, `openGraph` (`siteName: 'Dash Stack'`, type `website`) and `twitter: { card: 'summary' }`, following `app/(vocab)/layout.tsx`.
- [ ] Public pages stay indexable: `/learning/tests`, `/learning/topics` (with a description each), `/learning/tests/[testId]`, `/learning/topics/[topicId]`, `/learning/topics/[topicId]/exercises/[testId]`.
- [ ] Private pages set `robots: { index: false, follow: false }`: `/learning/tests/mine`, `/tests/new`, `/tests/[testId]/edit`, `/topics/mine`, `/topics/new`, `/topics/[topicId]/edit`, `/results/[attemptId]`.
- [ ] Existing page titles keep their text; the template adds the suffix.
- [ ] No data fetching for metadata. Per-resource titles need a server read that does not exist yet (an opening is a mutation), so they are out of scope.
- [ ] Verified in the rendered `<head>` (View Source) for one public and one private route.

### 🛠️ Implementation Plan
- [ ] Add `metadata` to `app/learning/layout.tsx`.
- [ ] Add `robots` and descriptions to the listed `page.tsx` files.

### 📚 Tech Details & References
- **Target Files:** `app/learning/layout.tsx`, `app/learning/**/page.tsx`
- **Reference:** `app/(vocab)/layout.tsx`

---

# Epic R2 — Learning foundations and discovery

**Card title:** `[EPIC] Redesign Learning Discovery: Catalogs and Owned Libraries`
**Labels:** `🏔️ Epic`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Build the shared Learning presentation primitives once, then apply them to the catalogs and owned libraries, which are the entry points to Learning.

### 🎯 Key Goals (In-Scope)
- [ ] Reusable pills and page layout primitives for all Learning screens.
- [ ] Catalog (tests and topics) and owned libraries match screens 1–2.

### 🚫 Out of Scope
- Search/filter/sort/pagination behaviour (unchanged).

### 🧩 Story & Task Decomposition
- [ ] `[TECH] R2-T1 Add Learning Presentation Primitives: Pills, Page Header, Section Card (2SP)`
- [ ] `[FEAT] R2-F1 Redesign Tests and Topics Catalog Pages (3SP)`
- [ ] `[FEAT] R2-F2 Redesign My Tests and My Topics Libraries (2SP)`

---

## `[TECH] R2-T1 Add Learning Presentation Primitives: Pills, Page Header, Section Card (2SP)`
**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
Several screens repeat the same pills and page header. Build them once in `entities/learning/ui` so every later card uses identical tokens.

### 📌 Prerequisites
- [ ] R1-F1 merged (page ground comes from the layout)

### 📋 Acceptance Criteria
- [ ] `LearningLevelPill({ level: EnglishLevel | null })`: A1/A2 → `bg-success/10 text-emerald-700 dark:text-emerald-400`; B1/B2 → `bg-primary/10 text-primary`; C1/C2 → `bg-chart-4/15 text-purple-700 dark:text-purple-300`; `null` → neutral `bg-muted text-muted-foreground` with text "No level". Always shows the level text.
- [ ] `LearningStatusPill({ tone, children })` with tones `success | warning | destructive | neutral | primary`, using the token table in `redesign/README.md`.
- [ ] `LearningPointsPill({ earned, max })`: full → success, partial → warning, zero → destructive. Text "earned / max" (exact format from `learning.md` §4).
- [ ] `LearningPageHeader({ eyebrow, title, description?, actions? })`: eyebrow `text-sm text-muted-foreground`, title `text-3xl font-semibold`, actions aligned right on `md+` and wrapping below.
- [ ] `LearningSectionCard`: `rounded-xl border bg-card` with optional header and divider footer.
- [ ] All exported from `entities/learning/index.ts`. RTL tests cover each tone and level band.
- [ ] `widgets/learning/page-shell/ui/learning-list-page.tsx` uses `LearningPageHeader` and `max-w-7xl px-8 py-8`.

### 🛠️ Implementation Plan
- [ ] Create the components in `entities/learning/ui/` (presentational only, props in, no hooks with data).
- [ ] Use `Badge` from `shared/ui/core/badge` as the base where it fits.
- [ ] Tests in `entities/learning/ui/*.test.tsx`.

### 📚 Tech Details & References
- **Mockups:** pills on `learning-01`, `-02`, `-04`, `-07`

---

## `[FEAT] R2-F1 Redesign Tests and Topics Catalog Pages (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **visitor**, I want **a clean catalog with grouped filters and readable cards**, so that **I can quickly find a test or topic at my level**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §1)
- Page header: eyebrow "Learning", title, description. Actions: "Browse topics", "My tests", "Create a topic" (outline) and "Create a test" (primary, `Plus` icon). Topics page: the same with Topics copy and its current actions.
- Filters inside one `LearningSectionCard`: Search (with leading search icon) taking the remaining width, then English level and Sort (fixed width ≈ 200 px). They stack vertically below `md`.
- Grid `grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4`.
- Card: title as link (`text-lg font-semibold`), description (muted, clamp 3 lines), row with `LearningLevelPill` and "N views" (`pageOpenCount`), footer separated by a divider with an outline button "Open test" / "Open topic" linking to the same URL.
- Pagination centered: "Previous", "Page X of Y", "Next" (keep the existing pagination logic and labels).

### 📋 Acceptance Criteria
- [ ] `/learning/tests` and `/learning/topics` match `learning-01-catalog.png` at 1440 px. At 375 px the cards are a single column and the filters stack.
- [ ] Keep: empty state "Try another search or clear the selected filters." + "Clear filters", error "Could not load …", "The catalog changed after this page was opened." + "Go to last page", URL state (`q`, level, sort, page).
- [ ] Card title link and "Open test" button both reach the detail page. Only one of them is in the tab order, or both have distinct accessible names.
- [ ] E07 cases in the manual test plan still hold.

### 🛠️ Technical Tasks
- [ ] `widgets/learning/catalog/ui/catalog-filters.tsx`, `catalog-card.tsx`, `catalog-results.tsx`, `learning-catalog.tsx`
- [ ] `views/learning/ui/learning-test-catalog-page.tsx`, `learning-topic-catalog-page.tsx`
- [ ] `entities/learning/ui/learning-catalog-skeleton.tsx`: match the new card shape.

---

## `[FEAT] R2-F2 Redesign My Tests and My Topics Libraries (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As an **author**, I want **my library cards to show publish state and visibility at a glance**, so that **I know what learners can see**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §2)
- Header: "My tests" / "My topics", description, actions "Browse tests" (outline) and "Create a test" (primary). The topics variant uses its own labels.
- Card: title (or "Untitled test" / "Untitled topic"), description, pills: visibility (neutral), **Published** (success) when `publishedAt` is set, otherwise **Draft** (warning), level pill if set, "N views", footer outline button "Edit test" / "Edit topic".

### 📋 Acceptance Criteria
- [ ] Matches `learning-02-my-tests.png`.
- [ ] Keep: signed-out state "Sign in to view and edit the tests you created.", empty state "Create a test to start building your library." (with actions), "Your … library changed after this page was opened.", "Visibility unavailable".
- [ ] No new data fields: Published/Draft comes from the existing `publishedAt`.

### 🛠️ Technical Tasks
- [ ] `widgets/learning/owned-library/ui/owned-library-card.tsx`, `owned-library-results.tsx`, `owned-library-access-state.tsx`
- [ ] `views/learning/ui/learning-owned-*-library-page.tsx`

---

# Epic R3 — Learning study: player, result, topic

**Card title:** `[EPIC] Redesign Learning Study Screens: Test Player, Result and Topic`
**Labels:** `🏔️ Epic`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Make taking a test and reading results clear and comfortable, with a persistent submit panel and full-width answer cards, without changing scoring, submission or expiry behaviour.

### 🎯 Key Goals (In-Scope)
- [ ] Two-column player with side panel (screen 3).
- [ ] Answer controls as cards; gaps and matching restyled.
- [ ] Result with score ring and per-question points pills (screen 4).
- [ ] Topic page with segmented tabs and readable materials (screen 5).

### 🚫 Out of Scope
- Any change to answers state, submission, retries, opening/recovery expiry, scoring, guest rules.
- Per-learner progress on topic exercises (no API data).

### 🧩 Story & Task Decomposition
- [ ] `[FEAT] R3-F1 Redesign Test Player Layout and Submit Side Panel (3SP)`
- [ ] `[FEAT] R3-F2 Restyle Player Answer Controls for All Question Types (3SP)`
- [ ] `[FEAT] R3-F3 Restyle Player Submit States and Attempt Alerts (2SP)`
- [ ] `[FEAT] R3-F4 Redesign Attempt Result With Score Ring and Points Pills (3SP)`
- [ ] `[FEAT] R3-F5 Redesign Topic Page Tabs, Exercise Cards and Materials (2SP)`

---

## `[FEAT] R3-F1 Redesign Test Player Layout and Submit Side Panel (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`, `🔥 High Priority`

### 🎯 User Story / Goal
As a **learner**, I want **the submit controls always visible beside the questions**, so that **I can submit long tests without scrolling back**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §3)
- Top: "Back to topic" link with `ChevronLeft` (only when opened from a topic, as today), eyebrow "Learning test", title `text-3xl font-semibold`, source attribution line (avatar + "by {displayName}") from `LearningSourceAttribution`.
- On the right of the title row: pill "This opening is valid for 24 hours" with a `Clock` icon. Static text: the 24-hour rule is fixed. Do not compute or tick a countdown.
- From ≈ 900 px (`min-[900px]:` or `lg:`, pick the closest standard breakpoint and note it in the PR): grid `[1fr_300px]`, gap 24 px. Questions on the left. Side panel on the right, `sticky top-6`.
- Side panel card 1: **Submit test** (full width, primary), hint "Unanswered questions will be marked incorrect.", **Clear answers** (outline, full width, only when shown today).
- Side panel card 2: **View latest result** (outline, full width). Guest warning in a warning callout (`bg-warning/20 text-amber-800 dark:text-amber-300`, `TriangleAlert` icon) with the existing text, and "Want to sign in?" + **Sign in** link.
- Groups: group title `text-xl font-semibold` ("Part 1 · …" is sample data), shared instruction paragraph, shared text in its own bordered `bg-card rounded-xl` block. Each question is its own card. Numbering runs across groups (as today).
- Below the breakpoint the panel stacks **after** the questions.

### 📋 Acceptance Criteria
- [ ] Matches `learning-03-test-player.png` at 1440 px. Stacked at 375 px.
- [ ] DOM order: questions before the submit panel, so the keyboard order stays logical.
- [ ] Leave-page warnings, guest warning text and "View latest result" behaviour unchanged.
- [ ] E06-01…E06-05 manual cases still hold. E2E `learning-critical-flows.spec.ts` passes.

### 🛠️ Technical Tasks
- [ ] `features/learning/take-test/ui/learning-player-session.tsx`, `learning-player-content.tsx`, `learning-player.tsx`
- [ ] `entities/learning/ui/learning-source-attribution.tsx`
- [ ] `features/learning/take-test/ui/learning-player-skeleton.tsx`: two-column skeleton.

---

## `[FEAT] R3-F2 Restyle Player Answer Controls for All Question Types (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **learner**, I want **large, clearly selected answer options**, so that **I can answer quickly on desktop and mobile**.

### 📌 Prerequisites
- [ ] R3-F1 merged

### ⚙️ Requirements (`learning.md` §3 Question types)
- **Single choice:** each option is a full-width card (`rounded-md border px-4 py-3`) containing the radio and label. Two columns on `md+` when all labels are short (≤ 40 chars), else one column. Selected: `border-primary bg-primary/10` with a 2 px primary border. The whole card is the click target (label wraps the input).
- **Multiple choice:** the same cards with checkboxes, one column. Keep the helper text "Select all that apply for question N".
- **Text:** input "Type your answer", max width ≈ 420 px.
- **Gaps:** inline input or select inside the prompt line, `h-9`, min-width by content. The prompt line height leaves room for the controls. Keep the select placeholder "Choose…".
- **Matching:** each row is a bordered card: left label, `ArrowRight` icon, select on the right ("Choose a match", option "Unanswered"). Below `sm`, stack the select under the label.
- Question heading: "N. {prompt}" `font-semibold`.

### 📋 Acceptance Criteria
- [ ] Visual parity with screen 3 for all five types.
- [ ] Radix/native semantics unchanged: radiogroup, checkbox group, `fieldset` with `aria-label`, select labels. Arrow keys work in radio groups.
- [ ] No answer-correctness hint appears before submission.
- [ ] RTL tests under `player-content/` pass unchanged.

### 🛠️ Technical Tasks
- [ ] `player-content/single-choice-answer.tsx`, `multiple-choice-answer.tsx`, `text-answer.tsx`, `gaps-question-prompt.tsx`, `gap-answer-field.tsx`, `gap-prompt-block-view.tsx`, `matching-answer.tsx`, `player-question-fieldset.tsx`, `question-answer-control.tsx`

---

## `[FEAT] R3-F3 Restyle Player Submit States and Attempt Alerts (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **learner on an unstable connection**, I want **clear submit states and recovery actions**, so that **I know whether my answers were sent**.

### 📌 Prerequisites
- [ ] R3-F1 merged

### ⚙️ Requirements (`learning.md` §8, top row)
- Submit button states (labels and disabled rules come from existing code):
  - default: primary;
  - **Submitting…**: primary with reduced opacity and spinner;
  - **Waiting for connection…**: muted background with a `WifiOff` icon, plus the hint "The submission will continue when the connection returns.";
  - **Retry same submission**: outline with primary text and border.
- Attempt alerts (`role='alert'`): `rounded-lg border-destructive/40 bg-destructive/5`, icon (`Clock` for expiry, `AlertCircle` for errors), bold destructive title, muted body, outline action button ("Open a new attempt" / "Retry opening").
- "This result has expired" state card: icon circle (warning tone), title, existing description, outline "Take the test again".

### 📋 Acceptance Criteria
- [ ] Each state reproducible with DevTools Offline or request blocking (see test plan E06-03-15/16, E06-06) and matching screen 8.
- [ ] `aria-busy` and disabled states unchanged.

### 🛠️ Technical Tasks
- [ ] `learning-player-session.tsx` (button and alert markup only)

---

## `[FEAT] R3-F4 Redesign Attempt Result With Score Ring and Points Pills (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`, `🔥 High Priority`

### 🎯 User Story / Goal
As a **learner**, I want **my score and per-question points to stand out**, so that **I immediately see what to review**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §4)
- Summary card: score ring (SVG circle, stroke `text-primary` on a `text-muted` track, percentage in the centre from `score.percentage`), heading "Your result", text "{earned} / {max} points", and "Available until {date}" from the existing `expiresAt` (authenticated only, as today). Actions on the right: "Take the test again" (outline), "Back to topic" (outline, only from topic).
- The ring is decorative (`aria-hidden`). The accessible score stays in text.
- Questions grouped like the player. Per question: card with "N. prompt", `LearningPointsPill` on the right, then answer lines:
  - "Your answer: … · Correct/Incorrect" (success/destructive text);
  - "Correct answer(s): …", "Accepted answers: …", "No answer";
  - gaps and matching: one line per gap or pair;
  - "Explanation: …" in a muted block when present.
- Inline guest result (same component) uses the same look.

### 📋 Acceptance Criteria
- [ ] Matches `learning-04-result.png`.
- [ ] Points-based only: never "x of y correct". Gaps and matching per unit.
- [ ] Keep "Result unavailable", "This result has expired", skeleton, "Return to exercise".
- [ ] Heading "N / M points" text stays queryable (E2E uses it).

### 🛠️ Technical Tasks
- [ ] `entities/learning/ui/learning-test-result.tsx`, `test-result/*` (`answer-lines`, `gap-answer-results`, `matching-answer-results`, `option-labels`, `question-answer-result`)
- [ ] `features/learning/view-result/ui/learning-result-content.tsx`, `learning-result-skeleton.tsx`
- [ ] New presentational `LearningScoreRing` in `entities/learning/ui` + RTL test (0 %, 63 %, 100 %).

---

## `[FEAT] R3-F5 Redesign Topic Page Tabs, Exercise Cards and Materials (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **learner**, I want **a readable topic page with clear exercise cards**, so that **I can study the theory and start exercises easily**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §5)
- Header: level pill, eyebrow "Learning topic", title, description. **No "Edit topic" button** (see §0.4 and R6-T3).
- Tabs "Exercises" / "Materials" as a segmented control (`TabsList` `rounded-lg bg-muted p-1`, active trigger `bg-card shadow-sm`). Keep `aria-label='Topic sections'`.
- Exercise cards: title (or "Exercise N"), description, primary link-button "Start exercise" when AVAILABLE. When RESTRICTED: disabled "Temporarily unavailable" with `aria-disabled` and a "Restricted" pill.
- Materials in a `LearningSectionCard` with `max-w-prose`-like line length. Typography for h1–h3, paragraphs, lists (nested), blockquote (left border, muted background), figure with caption (`text-sm text-muted-foreground`).

### 📋 Acceptance Criteria
- [ ] Matches `learning-05-topic.png`.
- [ ] Keep the empty texts "There are no exercises for this topic yet." and "There are no materials for this topic yet.".
- [ ] No progress indicators (no API data).
- [ ] External links still open in a new tab with `noopener`.

### 🛠️ Technical Tasks
- [ ] `features/learning/study-topic/ui/learning-topic-page.tsx`, `learning-topic-player-skeleton.tsx`
- [ ] `entities/learning/ui/learning-topic-materials.tsx`, `learning-topic-figure.tsx`

---

# Epic R4 — Learning authoring: test and topic editors

**Card title:** `[EPIC] Redesign Learning Authoring: Test Editor and Topic Editor`
**Labels:** `🏔️ Epic`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Make long test and topic drafts easier to scan: clear group and question blocks, a sticky publish panel, and readable exercise status. Save, publish, visibility, conflict and validation logic stay as they are.

### 🎯 Key Goals (In-Scope)
- [ ] Test editor matches screen 6.
- [ ] Topic editor matches screen 7.

### 🚫 Out of Scope
- Drag-and-drop, learner preview, images in questions (not implemented; see test plan README §7).
- Markdown shortcuts in the gap prompt.

### 🧩 Story & Task Decomposition
- [ ] `[FEAT] R4-F1 Redesign Test Editor Layout and Sticky Publish Panel (3SP)`
- [ ] `[FEAT] R4-F2 Redesign Group Cards and Question Blocks (3SP)`
- [ ] `[FEAT] R4-F3 Restyle Type-Specific Question Fields (3SP)`
- [ ] `[FEAT] R4-F4 Redesign Topic Editor Layout, Side Cards and Conflict Banner (2SP)`
- [ ] `[FEAT] R4-F5 Restyle Learning Materials Editor and Image Block (3SP)`
- [ ] `[FEAT] R4-F6 Restyle Topic Exercise Rows and Status Pills (2SP)`

---

## `[FEAT] R4-F1 Redesign Test Editor Layout and Sticky Publish Panel (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As an **author**, I want **publishing and visibility always visible beside my draft**, so that **I can see blocking issues while editing**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §6)
- Header row: eyebrow "Learning test · draft", title "Edit test", **Save draft** (primary) on the right. Keep the "Unsaved changes" / saving indicators near the button.
- Grid `[1fr_300px]` on `lg+`. Right column `sticky top-6`.
- "Test details" `LearningSectionCard`: Title, Description (textarea). No level/visibility fields here.
- "Publish and access" card (only for standalone tests, as today):
  - warning callout "Complete these items before publishing" with the existing issue list;
  - "Publishing uses the last saved version.";
  - **Publish saved version** (full width primary; disabled styling when disabled);
  - divider, "Visibility" label, select + **Change visibility** button (see §0.3), helper "Changes apply right away, separately from publishing.".
- Topic-exercise mode keeps its notice and "Back to topic" link in the header area. No publish card.
- Conflict banner "This draft changed elsewhere" uses the destructive banner style from screen 7.
- "Draft access unavailable" / "Draft unavailable" states use the R5-F1 state card.

### 📋 Acceptance Criteria
- [ ] Matches `learning-06-test-editor.png` layout at 1440 px. Single column at < `lg` with the publish card **after** the form.
- [ ] Publish/visibility labels and dialogs unchanged. E2E passes.
- [ ] E05-02, E05-11…E05-14 manual cases still hold.

### 🛠️ Technical Tasks
- [ ] `features/learning/edit-test/ui/learning-editor-form.tsx`, `learning-metadata-fields.tsx`, `learning-editor-skeleton.tsx`
- [ ] `entities/learning/ui/learning-visibility-control.tsx` (layout variant `stacked` for the side card, keep labels)
- [ ] `views/learning/ui/learning-editor.tsx`

---

## `[FEAT] R4-F2 Redesign Group Cards and Question Blocks (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As an **author of multi-part tests**, I want **each group and question visually separated with its tools at hand**, so that **I can reorganize a test without losing my place**.

### 📌 Prerequisites
- [ ] R4-F1 merged

### ⚙️ Requirements
- Group card: tinted header (`bg-muted/50`) with counter "GROUP N OF M" (`text-xs uppercase tracking-wide text-muted-foreground`). On the right: Move group up, Move group down, Duplicate group (outline `sm`), Remove group (outline, destructive text and border). Then Group title (full width); Shared instruction and Shared text / material side by side on `md+`.
- Questions inside the group card separated by `border-t`. Question header: "Question N" + type select (Single choice, Multiple choice, Text answer, Fill in the gaps, Matching pairs). On the right: Move up, Move down, Duplicate, Remove question (destructive outline). Question prompt. Type-specific fields (R4-F3). "Explanation after submission" textarea.
- Bottom bar: "+ Add question", "+ Add group" (dashed outline buttons) and helper "Up to 20 groups and 100 questions.".

### 📋 Acceptance Criteria
- [ ] Matches screen 6 group/question structure.
- [ ] Button accessible names unchanged (they may include the group/question number today; keep that).
- [ ] Confirmation dialogs (remove question/group, change type) unchanged in text and behaviour.

### 🛠️ Technical Tasks
- [ ] `features/learning/edit-test/ui/learning-groups-editor.tsx`, `learning-question-editor.tsx`

---

## `[FEAT] R4-F3 Restyle Type-Specific Question Fields (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As an **author**, I want **compact, clear controls for options, accepted answers, gaps and pairs**, so that **I can build each question type quickly**.

### 📌 Prerequisites
- [ ] R4-F2 merged

### ⚙️ Requirements (`learning.md` §6 Question block)
- **Single / multiple choice:** helper line (existing text). Each option row: radio or checkbox, label editor (full width; the correct option gets `border-success` and a light success background), icon buttons ↑ ↓ ✕ (`ArrowUp`, `ArrowDown`, `X` in destructive). Keep their accessible names. "+ Add option" dashed button and helper "2–10 options.".
- **Text:** accepted answers as removable chips (`rounded-md border px-2`, ✕ in destructive) + "+ Add accepted answer" dashed button. Editing an answer must still be possible: if today each answer is an input, keep inputs styled as chips rather than read-only chips.
- **Gaps:** prompt editor with gap chips ("Gap N", `bg-primary/10 text-primary rounded`), "Insert gap" outline-primary button in the question header. Per-gap cards in a 2-column grid: "Gap N", segmented toggle "Type an answer" / "Choose an option", then accepted answers or options with the correct one marked.
- **Matching:** three columns "Left items", "Right items", "Correct pairs" (select per left item, "Unassigned"), helper "2–20 pairs. Every left item needs its own right item.". Stack on `< md`.

### 📋 Acceptance Criteria
- [ ] Matches screen 6 for each type.
- [ ] RTL tests in `learning-question-editor-fields/*.test.tsx` pass unchanged (they query labels like "Correct answer option N").
- [ ] Limits and validation messages unchanged.

### 🛠️ Technical Tasks
- [ ] `learning-question-editor-fields/single-choice-question-fields.tsx`, `multiple-choice-question-fields.tsx`, `text-question-fields.tsx`, `gaps-question-fields.tsx`, `gaps-question/*`, `matching-question-fields.tsx`, `learning-label-editor.tsx`

---

## `[FEAT] R4-F4 Redesign Topic Editor Layout, Side Cards and Conflict Banner (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **topic author**, I want **publishing, visibility and deletion in a clear side column**, so that **dangerous actions are separated from editing**.

### 📌 Prerequisites
- [ ] R4-F1 merged (reuse its layout pattern)

### ⚙️ Requirements (`learning.md` §7)
- Conflict banner at the top (full width, destructive tone, `AlertCircle`): "This draft changed elsewhere" + existing body text (§0.3), outline-destructive "Load latest draft" on the right.
- Header: eyebrow "Learning topic · draft", "Edit topic", **Save draft**.
- Left column: "Topic details" card (Title, Description, English level select with "Not specified", A1–C2), then materials (R4-F5) and exercises (R4-F6).
- Right column (`sticky top-6`):
  - "Publish topic" card: helper "Publishes the saved draft. Exercises pending removal leave the live topic only after you publish.", **Publish saved version** (§0.3), divider, visibility select + **Change visibility**;
  - "Delete topic" card with destructive border tone: title in destructive, helper "You'll choose whether its exercises stay as private tests or are deleted too.", full-width destructive "Delete topic…".

### 📋 Acceptance Criteria
- [ ] Matches screen 7 layout. Stacks on `< lg` (publish card, then delete card, after the form).
- [ ] "Draft access unavailable" / "Checking access…" / "Check access and reload" unchanged in behaviour.
- [ ] E08-07…E08-10 manual cases still hold.

### 🛠️ Technical Tasks
- [ ] `widgets/learning/topic-editor/ui/learning-topic-editor-form.tsx`, `learning-topic-editor-skeleton.tsx`
- [ ] `features/learning/edit-topic/ui/learning-topic-metadata-fields.tsx`
- [ ] `views/learning/ui/learning-topic-editor.tsx`

---

## `[FEAT] R4-F5 Restyle Learning Materials Editor and Image Block (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **topic author**, I want **a document-like materials editor**, so that **what I write looks close to what learners will read**.

### 📌 Prerequisites
- [ ] R4-F4 merged

### ⚙️ Requirements (`learning.md` §7 Learning materials)
- Card header "Learning materials" with the inline formatting toolbar on the right (Bold, Italic, Underline, Link as icon toggle buttons in a bordered group; active mark `bg-primary/10 text-primary`). The toolbar acts on the focused block exactly as today. If today's toolbar is per-block, keep it per-block and only restyle it. Do not change editor logic.
- Blocks render close to their final typography: heading with a compact level select ("H1" style, keep `aria-label='Heading level'`), paragraph, bulleted/numbered lists, quote (muted background), image block. The focused block gets a primary ring.
- Image block: dashed drop area with `ImageIcon` and "Upload image" (keep the existing upload control and its accessible name; `Replace image` when an image exists), caption input "Image caption", helper "Up to 50 images per topic." and the existing limit message.
- Bottom: separated row of outline `sm` buttons "Add heading", "Add paragraph", "Add bulleted list", "Add numbered list", "Add quote", "Add image".
- Keep the empty text "No material blocks yet. Add a heading, paragraph, list, or quote." and per-block move/remove controls (style them as icon buttons with existing names).

### 📋 Acceptance Criteria
- [ ] Matches screen 7 materials card.
- [ ] Paste sanitization toast, link validation, upload errors and limits unchanged.
- [ ] RTL tests for the materials editor pass unchanged.

### 🛠️ Technical Tasks
- [ ] `features/learning/edit-topic/ui/learning-topic-materials-editor.tsx`, `learning-material-block-editor.tsx`, `learning-material-inline-editor.tsx`, `learning-material-image-upload.tsx`

---

## `[FEAT] R4-F6 Restyle Topic Exercise Rows and Status Pills (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **topic author**, I want **each exercise row to show its status and only the actions that apply**, so that **I can manage removals safely**.

### 📌 Prerequisites
- [ ] R4-F4 merged

### ⚙️ Requirements (`learning.md` §7 Exercises)
- Card header "Exercises" with primary "+ Add exercise" on the right. Pending copy notice as an info strip (`bg-primary/10 text-primary`, spinner) "Copying exercise…" / "Retry pending copy".
- Row card: stacked ▲▼ reorder icon buttons on the left (keep names), title (or "Exercise N"), status pill, then actions:
  - Available (published): Edit exercise, Remove from draft;
  - Available (never published): Edit exercise, Keep private, Delete copy (destructive filled);
  - Pending removal: Restore to draft (outline primary);
  - Restricted: Delete restricted test (destructive filled);
  - Deleted: muted row, no actions.
- Pill tones: Available → success; Pending removal → warning; Restricted / "Pending removal · Restricted" → destructive; Deleted → neutral.

### 📋 Acceptance Criteria
- [ ] Matches screen 7 exercise list for all five row kinds.
- [ ] Which actions appear is still decided by the existing model (`learning-topic-exercise.ts`); the UI only maps status to tone.
- [ ] Confirmation copy, "Retry removal", "Retry restore" unchanged.

### 🛠️ Technical Tasks
- [ ] `features/learning/edit-topic/ui/learning-topic-exercise-list.tsx`, `topic-exercise/*`, `copy-source/pending-copy-notice.tsx`

---

# Epic R5 — Shared states, dialogs, skeletons

**Card title:** `[EPIC] Redesign Learning States, Dialogs and Skeletons`
**Labels:** `🏔️ Epic`, `🎨 Frontend`

### 🏔️ Epic Overview & Business Goal
Unify the non-happy-path screens (signed-out, empty, unavailable, expired) and the Learning dialogs so they look like one product.

### 🧩 Story & Task Decomposition
- [ ] `[FEAT] R5-F1 Unify Learning Empty, Sign-In and Unavailable State Cards (2SP)`
- [ ] `[FEAT] R5-F2 Redesign Topic Deletion, Removal Confirmation and Exercise Picker Dialogs (3SP)`
- [ ] `[FEAT] R5-F3 Align Learning Skeletons With New Layouts (1SP)`

---

## `[FEAT] R5-F1 Unify Learning Empty, Sign-In and Unavailable State Cards (2SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **user who hits a dead end**, I want **a clear explanation and a next step**, so that **I am never stuck on a blank page**.

### 📌 Prerequisites
- [ ] R2-T1 merged

### ⚙️ Requirements (`learning.md` §8)
- One presentational `LearningStateCard({ icon, tone, title, description, actions, variant: 'solid' | 'dashed' })` in `entities/learning/ui`: centered, icon in a tinted circle, title `text-lg font-semibold`, muted description, actions row.
- Apply to:
  - signed-out library ("My tests", lock icon, primary "Sign in");
  - empty library (dashed, check icon, "Create a test" primary + "Browse tests");
  - "Draft access unavailable" (shield icon, "Check access and reload");
  - "This result has expired" (clock, warning tone);
  - Session unavailable;
  - Test unavailable / Topic unavailable;
  - catalog changed ("Go to last page", "Clear filters").

### 📋 Acceptance Criteria
- [ ] All listed states match screen 8. Texts unchanged.
- [ ] `learning-sign-in-state.tsx`, `learning-auth-gate.tsx`, `learning-page-error.tsx`, `owned-library-access-state.tsx` use the shared card.
- [ ] RTL tests pass unchanged. Add one test per tone.

### 🛠️ Technical Tasks
- [ ] New `entities/learning/ui/learning-state-card.tsx` + test.
- [ ] Refactor the listed components to use it (markup only).

---

## `[FEAT] R5-F2 Redesign Topic Deletion, Removal Confirmation and Exercise Picker Dialogs (3SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **topic author**, I want **destructive choices to be explicit and the exercise picker easy to scan**, so that **I don't delete or copy the wrong thing**.

### 📌 Prerequisites
- [ ] R4-F6 merged

### ⚙️ Requirements (`learning.md` §8)
- "Delete this topic?" dialog: radio options as full-width cards ("Keep exercises private in my library" selected by default, "Delete the topic exercises too"); selected card `border-primary bg-primary/10`. Show the existing affected-count and explanation text. Note "Unsaved changes to this topic will be discarded." when applicable. Footer Cancel (outline) + Delete topic (destructive).
- Confirmation dialog (`learning-confirmation-dialog.tsx`), e.g. "Remove exercise from the draft?": title, muted description, Cancel + action button. Use destructive variant only for delete actions.
- "Add an exercise" picker: filters row (Search tests with placeholder "Title or description", English level, Sort by), list in a bordered container with dividers. Row: title, description (or "No description"), summary line "Your test · Current draft · B1" / "Public test · Published version · No level" (existing `sourceSummary`), and the outline button **Copy to topic** (§0.3). Pending row shows a disabled "Copying exercise…" button.

### 📋 Acceptance Criteria
- [ ] Dialogs match screen 8. Focus trap, Esc, return focus unchanged.
- [ ] Keyboard: radio cards with arrow keys. Picker rows reachable by Tab.
- [ ] E2E copy flow passes.

### 🛠️ Technical Tasks
- [ ] `features/learning/delete-topic/ui/*`, `entities/learning/ui/learning-confirmation-dialog.tsx`, `features/learning/edit-topic/ui/copy-source/*`, `learning-test-copy-source-picker.tsx`

---

## `[FEAT] R5-F3 Align Learning Skeletons With New Layouts (1SP)`
**Labels:** `✨ Feature`, `🎨 Frontend`

### 🎯 User Story / Goal
As a **user on a slow connection**, I want **loading placeholders shaped like the final page**, so that **the page doesn't jump when data arrives**.

### 📌 Prerequisites
- [ ] R3 and R4 merged

### 📋 Acceptance Criteria
- [ ] Every Learning skeleton (catalog, player, result, topic, test editor, topic editor, create pages, question) mirrors the new grid/columns and card shapes (screen 8 skeleton card).
- [ ] Screen-reader loading texts ("Loading learning test…", etc.) unchanged.
- [ ] With Slow 3G there is no visible layout shift between skeleton and content (CLS < 0.1 in Lighthouse on `/learning/tests`).

### 🛠️ Technical Tasks
- [ ] All `*-skeleton.tsx` under `features/learning`, `widgets/learning`, `entities/learning/ui`.

---

# Epic R6 — Quality, tokens and follow-ups

**Card title:** `[EPIC] Redesign Quality Gate, Contrast Tokens and Follow-ups`
**Labels:** `🏔️ Epic`, `🎨 Frontend`, `🧪 QA / Tests`

### 🧩 Story & Task Decomposition
- [ ] `[TECH] R6-T1 Raise Blue Palette Contrast for Muted Text and Primary (1SP)`: **ON HOLD** until the redesign is finished; needs product approval
- [ ] `[TECH] R6-T2 Run Visual and Accessibility Regression Pass on Redesigned Screens (2SP)`
- [ ] `[TECH] R6-T3 Expose Viewer Edit Permission on Opened Topic for "Edit topic" Link (2SP)`: **ON HOLD** until the redesign is finished; not UI-only

---

## `[TECH] R6-T1 Raise Blue Palette Contrast for Muted Text and Primary (1SP)`
> **Status: ON HOLD.** Do not implement during the redesign.

**Labels:** `⚙️ Tech Task`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
In the Blue palette `--muted-foreground` is `#B3B3B3` (2.1:1 on white) and `--primary` is `#4880FF` (3.6:1 for white text). Both fail WCAG AA. The mockups use `#5F6670` and `#2F66E8`. Indigo and Teal already pass. See `redesign/README.md` notes 1–2.

### 📌 Prerequisites
- [ ] Explicit approval from the product owner. This changes the whole app, not only Learning.

### 📋 Acceptance Criteria
- [ ] `shared/styles/theme.css` (light, Blue) uses AA-compliant values for `--muted-foreground` (≥ 4.5:1 on `--background`) and `--primary` (white text ≥ 4.5:1). Dark mode values re-checked.
- [ ] `--sidebar-*` aliases follow automatically.
- [ ] Lighthouse accessibility contrast audit passes on `/learning/tests`, `/vocab/catalog`, `/sign-in`.

### 🛠️ Implementation Plan
- [ ] Update the two tokens (oklch) in `theme.css`.
- [ ] Screenshot check across auth, vocab, learning, dashboard.

---

## `[TECH] R6-T2 Run Visual and Accessibility Regression Pass on Redesigned Screens (2SP)`
**Labels:** `⚙️ Tech Task`, `🧪 QA / Tests`

### ⚙️ Technical Goal & Context
Confirm the redesign changed only the look.

### 📌 Prerequisites
- [ ] R1–R5 merged

### 📋 Acceptance Criteria
- [ ] All frontend checks from §0.2 pass on `dev`. CI E2E "Vocabulary Browser E2E" (includes Learning critical flows) green.
- [ ] Each of the 8 Learning screens and 3 sidebar states compared with its PNG in light and dark, Blue/Indigo/Teal, at 1440 px and 375 px. Differences listed and either fixed or accepted in the PR.
- [ ] Keyboard-only walkthrough of player, result, test editor and topic editor (test plan E10-01-01/02).
- [ ] A list of every UI label that changed is handed over, so the manual browser test plan (`docs/testing/manual-browser/`) can be updated before the final run.

---

## `[TECH] R6-T3 Expose Viewer Edit Permission on Opened Topic for "Edit topic" Link (2SP)`
> **Status: ON HOLD.** Do not implement during the redesign.

**Labels:** `⚙️ Tech Task`, `🛠️ Backend`, `🎨 Frontend`

### ⚙️ Technical Goal & Context
Screen 5 shows "Edit topic" for the author on the topic page. `OpenedLearningTopic` (GraphQL) has no field saying whether the viewer may edit, so the UI cannot decide without a contract change. **Deferred:** not part of the UI-only redesign. Needs a product decision and an API change.

### 📋 Acceptance Criteria (when scheduled)
- [ ] `OpenedLearningTopic.viewerCanEdit: Boolean!` (or equivalent), computed server-side from current ownership and restrictions; schema export and frontend codegen updated.
- [ ] The topic page shows "Edit topic" (link to `ROUTES.learningTopicEdit`) only when true; guests and other users never see it.
- [ ] Unit/integration tests for the resolver; RTL test for both branches.
