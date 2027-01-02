# Frontend Architecture Guide — Dash Stack

This document outlines the architectural principles, design patterns, and engineering standards for the **Dash Stack** frontend application. It serves as the single source of truth for technical decision-making, onboarding, and architectural consistency.

---

## 📑 Table of Contents

1. [Architectural Tenets](#-1-architectural-tenets)
2. [Layer Decomposition (FSD v2.1)](#-2-layer-decomposition-fsd-v21)
3. [Public API Contracts & Import Standards](#-3-public-api-contracts--import-standards)
4. [Server & Client Boundary Architecture](#-4-server--client-boundary-architecture)
5. [State Management & Data Synchronization Model](#-5-state-management--data-synchronization-model)
6. [Security & Production Hardening](#-6-security--production-hardening)
7. [Testing Strategy & Quality Gates](#-7-testing-strategy--quality-gates)
8. [Automated CI/CD Quality Pipeline](#-8-automated-cicd-quality-pipeline)

---

## 🏛️ 1. Architectural Tenets

Our frontend architecture is governed by five core tenets:

1. **Unidirectional Dependency Flow**: Code on higher layers can only import from strictly lower layers. Lower layers must have zero awareness of higher layers.
2. **Server-First Mindset**: Leverage Next.js 15 App Router and React Server Components for data fetching and layout composition. Client components (`'use client'`) are strictly reserved for interactive leaves.
3. **Explicit Contracts Over Magic**: All re-exports must be explicitly named. Wildcard exports (`export *`) are forbidden to ensure bulletproof tree-shaking, predictable contracts, and zero leakage of internal utilities.
4. **Strong Runtime & Compile-Time Safety**: Every boundary (API requests, URL search params, forms, environment variables) is validated at runtime via **Zod** and synchronized with **TypeScript** static types.
5. **Automated Architectural Enforcement**: Architecture rules are enforced through automated linters (**Steiger**, **ESLint Flat Config**, **TypeScript Strict Mode**), ensuring violations fail in CI before code can be merged.

---

## 🧱 2. Layer Decomposition (FSD v2.1)

The application adopts the **Feature-Sliced Design (FSD)** methodology, customized for the Next.js 15 App Router:

```text
src/
├── app/          # Layer 6: App Router Root (routes, layouts, providers, middleware)
├── views/        # Layer 5: Page-level compositions (assemblies for App Router)
├── widgets/      # Layer 4: Self-contained UI blocks (headers, sidebars, tables, boards)
├── features/     # Layer 3: User-driven use cases & interactions (auth, manage-task, invite)
├── entities/     # Layer 2: Business domain entities (user, organization, task, label)
└── shared/       # Layer 1: Infrastructure, UI primitives, API client, configs, utilities
```

```text
  ┌────────────────────────────────────────────────────────────────────────┐
  │  Layer 6: app/        (Routes, Root Layout, Route Handlers, Middleware)│
  └───────────────────────────────────┬────────────────────────────────────┘
                                      │  imports from ▼
  ┌───────────────────────────────────▼────────────────────────────────────┐
  │  Layer 5: views/      (Page Assemblies: task-kanban-page, sign-in)     │
  └───────────────────────────────────┬────────────────────────────────────┘
                                      │  imports from ▼
  ┌───────────────────────────────────▼────────────────────────────────────┐
  │  Layer 4: widgets/    (Composite Blocks: Header, Sidebar, TasksTable)  │
  └───────────────────────────────────┬────────────────────────────────────┘
                                      │  imports from ▼
  ┌───────────────────────────────────▼────────────────────────────────────┐
  │  Layer 3: features/   (Use Cases: auth, manage-task, manage-label)     │
  └───────────────────────────────────┬────────────────────────────────────┘
                                      │  imports from ▼
  ┌───────────────────────────────────▼────────────────────────────────────┐
  │  Layer 2: entities/   (Domain Models: user, organization, task, label) │
  └───────────────────────────────────┬────────────────────────────────────┘
                                      │  imports from ▼
  ┌───────────────────────────────────▼────────────────────────────────────┐
  │  Layer 1: shared/     (UI Core, API Client, Libs, Providers, Configs)  │
  └────────────────────────────────────────────────────────────────────────┘
```

### Layer Responsibilities

| Layer | Responsibility | Allowed Dependencies | Examples |
| :--- | :--- | :--- | :--- |
| **`app/`** | Next.js App Router entry points, root layouts, middleware, proxy handlers, error boundaries | `views`, `widgets`, `features`, `entities`, `shared` | `src/app/(dashboard)/tasks/page.tsx`, `src/middleware.ts` |
| **`views/`** | Page-level compositions that connect widgets and features to App Router pages | `widgets`, `features`, `entities`, `shared` | `src/views/task/ui/task-kanban-page.tsx`, `src/views/auth/` |
| **`widgets/`** | Autonomous, composite UI blocks combining features and entities | `features`, `entities`, `shared` | `tasks-table`, `task-board`, `app-sidebar`, `team-switcher` |
| **`features/`** | User interactions providing concrete business value (use cases) | `entities`, `shared` | `manage-task`, `auth`, `manage-label`, `update-profile` |
| **`entities/`** | Core business domain models, entity-specific UI cards, selectors, and queries | `shared` | `entities/task`, `entities/organization`, `entities/user` |
| **`shared/`** | Reusable UI design system (`ui/core/*`), API clients, utility functions, providers, domain types | None (Layer 1) | `shared/ui/core/button`, `shared/api`, `shared/lib` |

### Reference decomposition: Learning

Learning is split across layers (ADR-0012): `shared/api/learning-graphql` (transport + codegen), `entities/learning` (schemas, API adapters, queries, shared UI), `features/learning/*` (`catalog-filters`, `create-test`, `create-topic`, `take-test`, `study-topic`, `edit-test`, `edit-topic`, `delete-topic`), `widgets/learning/*` (`catalog`, `owned-library`, `topic-editor`), and a thin `views/learning` (pages, skeletons, page hooks only).

---

## 🔒 3. Public API Contracts & Import Standards

### 1. Explicit Named Exports Rule
To guarantee tree-shaking, predictable code completion, and clean isolation:
* **NEVER use wildcard exports** (`export * from './module'`).
* **ALWAYS use explicit named exports** (`export { foo, type Bar } from './module'`).
* This rule is enforced automatically by ESLint:
  ```js
  'no-restricted-syntax': [
    'error',
    {
      selector: 'ExportAllDeclaration',
      message: 'Wildcard exports (`export * from ...`) are forbidden. Use explicit named exports instead.',
    },
  ],
  ```

### 2. Public API Entry Points (`index.ts` & `server.ts`)
* Every slice on `entities`, `features`, and `widgets` exposes a public API via `index.ts`.
* Server-only code is exposed strictly via `server.ts` (e.g. `@/entities/organization/server`).
* Direct cross-slice imports into internal folders (e.g. `@/features/auth/ui/internal-helper`) are forbidden by Steiger.

### 3. Tree-Shaking Exception for `@/shared/ui/core/*`
* To prevent Next.js bundle bloat when using shadcn/Radix components, `src/shared/ui/core/` intentionally omits a giant barrel file `index.ts`.
* Components must be imported directly from their respective paths:
  ```tsx
  // ✅ Correct (Optimal tree-shaking)
  import { Button } from '@/shared/ui/core/button'
  import { Dialog } from '@/shared/ui/core/dialog'

  // ❌ Forbidden (Causes bundling of all Radix primitives)
  import { Button, Dialog } from '@/shared/ui/core'
  ```

---

## ⚡ 4. Server & Client Boundary Architecture

```text
  User Browser                Next.js Server                   Backend API
       │                            │                               │
       │  1. Navigates to /tasks    │                               │
       ├───────────────────────────►│  2. serverApi.get('/tasks')   │
       │                            ├──────────────────────────────►│
       │                            │◄──────────────────────────────┤
       │  3. SSR HTML + Hydration   │                               │
       │◄───────────────────────────┤                               │
       │                            │                               │
       │  4. Submit Form Action     │                               │
       ├───────────────────────────►│  5. Zod Schema Validation    │
       │                            │  6. Session Cookie Guard      │
       │                            │  7. proxyApi.post('/tasks')   │
       │                            ├──────────────────────────────►│
       │                            │◄──────────────────────────────┤
       │  8. Action Result          │                               │
       │◄───────────────────────────┤                               │
       ▼ (Optimistic Cache Update)  ▼                               ▼
```

### 1. Server-Only Isolation
* Any file performing server-side database access, API calls with secrets, or cookie operations is marked with `import 'server-only'` or named `*.server.ts`.
* Next.js bundling ensures server code is never shipped to the client bundle.

### 2. Type-Safe Action Builders
All Server Actions are constructed through robust builder patterns:
* **`createAction`**: Validates input schema via Zod and extracts authentication context from session cookies.
* **`createOrgAction`**: Extends `createAction` by verifying organization membership and user role permissions before executing domain logic.

### 3. Proxies to the Backends
| Route | Goes to | Credential added on the server |
| :--- | :--- | :--- |
| `/api/proxy/*` | core-api, `/api/*` | access token from the cookie |
| `/api/social/*` | social-chat, only `/v1/*` | service token that core-api issues for this person |

Both use `forwardProxyRequestFacade` from `shared/api/proxy`: the same `Origin` check, path and body limits, session refresh and error format. `/api/proxy` passes other cookies of core-api to the browser, but not the session cookies. `/api/social` passes no cookies in either direction; it also forwards `Idempotency-Key` to social-chat and `Retry-After` back.

* The service token stays on the Next.js server. It is kept in memory until 30 seconds before it expires, under the whole access token of the person, and `clearAuthCookies()` removes it at sign-out. With several Next.js instances, the others keep it for at most 5 minutes, the limit that [ADR-0015](../docs/adr/0015-social-chat-service-token.md) accepts.
* Only core-api decides that a person is signed out. A `401` from social-chat becomes `502`, and its token is replaced only when it is at least 30 seconds old, because core-api issues at most 30 a minute per person.

### 4. Connection to social-chat
`shared/api/social-chat` holds the only SignalR connection of a browser tab.

* `useChatHub()` keeps the connection open while the component is on the page and returns its status. Two components share one connection. One second after the last one leaves, the connection closes.
* `chatHub.on(event, handler)` listens to server events and survives reconnects. `chatHub.invoke(method, ...args)` calls the hub.
* Every connection starts with a new token from `/api/proxy/auth/service-token`. The token is only in memory.
* The server closes the connection when the token expires, about every 5 minutes. The client reconnects with pauses that grow from 1 to 30 seconds. `connecting` is a normal state; show a problem only for `disconnected`.
* Sign-out closes the connection in every tab through `subscribeToAuthSessionEvents()`.
* SignalR is loaded with `import()` on the first connection, so pages without chat do not download it.
* The app has no Content Security Policy today. When one is added, `connect-src` needs the origin of `NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL` with `ws:` or `wss:`.

### 5. REST client and types of social-chat
`shared/api/social-api` holds everything to call the REST API of social-chat.

* `socialApi` is the client for the browser, through `/api/social`. `socialServerApi` from `@/shared/api/server` is the client for Server Components; it calls the service directly with the service token of the person. Both use the same paths, such as `/v1/me/profile`.
* The types and lists of codes come from `social-chat/openapi/social-chat.json`. After that file changes, run `pnpm --filter frontend social-chat:generate` and commit the result. `social-chat:check` fails in CI when it is out of date.
* `ApiError.code` is the code of the error, such as `PROFILE_REQUIRED`; `ApiError.fieldErrors` are the wrong fields of `VALIDATION_FAILED`.
* Language names come from `getLanguageOptions()` in `@/entities/language-profile/server`. Node.js and browsers can have different names, so only the server makes them and passes them to client components.

The language profile form is `/partners/profile`. After saving it always opens `/partners` and takes no return address, so it cannot redirect to another site.

**Partner search** is `/partners`, a partner is `/partners/<userId>`.

* The filters live in the URL (`widgets/partners/model/search-params.ts`). The server loads the first page with the same options as the browser (`entities/partner`) and passes it through `HydrationBoundary`, so the browser does not search again.
* `usePartnerSearch` loads the next pages. One page is one search of the 60 a minute, so nothing repeats by itself except a limited search, which waits for `Retry-After`. People who appear on two pages are shown once.
* Responses depend on the person: every request on the server has its own `QueryClient`, and nothing is cached between requests.
* Everything about partners in TanStack Query starts with `partnerKeys.all`. After a change of the profile or a block, drop this key and refresh the route, or the page shows old data.
* `PartnerMainAction` shows one action by priority: chat, incoming request, sent request, waiting time, send. The last one is the `sendAction` slot, filled with `SendRequestButton`.

**Requests** are `/partners/requests`; the tab lives in the URL (`?tab=sent`).

* The server loads the first page of both lists (`entities/chat-request`), because both numbers are in the tabs. The browser reads them again on focus, after every connection of the hub and after every change (after a next page that is on its way, so "Load more" is not lost): other tabs of the same person get no event about an answer.
* A change of a request also changes what partner pages show:
  * Sending from a card updates that person in the loaded searches (`updatePartnerContact`). The change is made again when a next page that was already on its way arrives (`patchQueries`). A new search would cost one of the 60 a minute and would lose the loaded pages while the person still looks at them. After opening another page and going back, the search starts from its first page: that is the price of the refresh on leaving.
  * After sending from a profile the button shows the new state by itself. It does not wait for a refresh, which can end seconds later. The change stays with that copy of the profile, so going back shows it too, and a newer copy from the server always wins (`useNewContact`).
  * An answer, a cancelled request or an event drops `partnerKeys.all`.
  * `useRefreshOnLeave` refreshes the route when the page closes, because the router cache would show the old page after going back.
* Use `useRequestEvents` for hub events. It validates them and calls `onConnected` after every connection, because events sent while the browser was away are lost.
* `RATE_LIMITED` comes from the daily limit and from the limit of attempts a minute. The daily one has `nextAttemptAt` and a wait of more than a minute.

**Chat** is `/chat`, an open chat is `/chat/<conversationId>`.

* `app/(social)/chat/layout.tsx` shows the whole screen (`widgets/chat/chat-screen`) for both routes, and both pages are empty. So opening another chat does not wait for the server, and the list keeps its place.
* Only the browser reads chats. It has to read them after it connects anyway, and messages must not stay in the router cache for the next person. The cache of TanStack Query is the only state of conversations and messages; everything in it starts with `conversationKeys.all` (`entities/conversation`).
* The history of a chat is one entry: messages sorted by `seq`, without repeats and without gaps (`model/history.ts`). A message that came before its neighbours waits in `ahead`, and the gap is read with `afterSeq`. A refetch reads only what came after the last message, so `invalidateQueries` is the way to catch up: it runs after every connection of the hub and when the tab becomes visible.
* `useConversationEvents` validates the hub events. An event changes the loaded chats at once. When it cannot be applied exactly (a chat that is not loaded, or a gap), the chat is read again with `GET /v1/conversations/{id}`.
* `reloadQueries` invalidates an infinite query after a first or next page that is on its way. A plain invalidation would cancel that page.
* `useMarkRead` (`features/chat/mark-read`) gets the greatest `seq` that stayed on the screen of a visible tab for 400 ms (`useSeenMessages`) and sends at most one mark a second. Only the mark that the service returns counts as saved: after every read of the chat, also after a connection, a greater `seq` from the screen is sent again. `partnerLastReadSeq` is kept up to date for the Sent and Read of CH-F6.
* `useMessageScroll` owns the scroll position. The list is virtual (`@tanstack/react-virtual`, `anchorTo: 'end'`), so older messages come above without a jump. Do not move the area from another place. Any input of the person cancels a move that is not finished. On iOS the virtualizer cannot correct the position while the area moves, so older pages wait until the finger and the scroll stop (`useStillArea`).
* Text of a message is always plain text. `LinkedText` (`features/chat/open-link`) makes links only from http and https addresses, and they open after a confirmation.
* The place of the message field is marked in `loaded-chat.tsx`.

The features of partner search and chat live in the group `features/chat/`: the FSD linter allows 20 ungrouped slices in a layer. Slices in a group still cannot import each other. Widgets have the same limit, so the chat screen is in `widgets/chat/`.

Partner search and chat are behind `NEXT_PUBLIC_SOCIAL_CHAT_ENABLED`, off by default. Read it as `env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED` from `@/shared/config`. Every page under `app/(social)` calls `ensureSocialChatEnabled()` first, because Next.js renders a page alongside its layout and can render it without the layout. `socialServerApi` and `/api/social` also send nothing while the flag is off.

---

## 🔄 5. State Management & Data Synchronization Model

We apply the **Separation of State Concerns** principle:

```text
  ┌─────────────────────────────────────────────────────────────────────────────────┐
  │                          STATE MANAGEMENT ARCHITECTURE                          │
  ├───────────────────┬───────────────────┬───────────────────┬─────────────────────┤
  │     URL State     │   Server Cache    │   Client State    │     Form State      │
  │      (nuqs)       │ (TanStack Query)  │     (Zustand)     │     (RHF + Zod)     │
  ├───────────────────┼───────────────────┼───────────────────┼─────────────────────┤
  │ • Search query    │ • Tasks list/item │ • Sidebar toggle  │ • Input values      │
  │ • Active filters  │ • Organizations   │ • Modal open/close│ • Field validation  │
  │ • Page number     │ • User profile    │ • Command menu    │ • Error messages    │
  │ • View (table/kan)│ • Background sync │ • Transient UI    │ • Submission status │
  └───────────────────┴───────────────────┴───────────────────┴─────────────────────┘
```

1. **URL State (`nuqs`)**:
   * Single source of truth for all query parameters (filters, pagination, sort, layout view).
   * Ensures shareable, bookmarkable, and reload-proof UI state.
2. **Server Cache State (`TanStack Query v5`)**:
   * Handles asynchronous caching, background revalidation, and optimistic updates.
3. **Client Transient State (`Zustand`)**:
   * Used strictly for local, non-persistent UI state (e.g. sidebar expand/collapse, command palette open state).
4. **Form State (`React Hook Form` + `Zod`)**:
   * Uncontrolled inputs with high-performance re-rendering and strict schema validation.

---

## 🛡️ 6. Security & Production Hardening

* **Security Headers**: Standard enterprise headers configured in [next.config.ts](file:///Users/ihor/Desktop/dash-stack/frontend/next.config.ts):
  * `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`)
  * `X-Frame-Options: SAMEORIGIN` (Clickjacking defense)
  * `X-Content-Type-Options: nosniff` (MIME sniffing prevention)
  * `Referrer-Policy: origin-when-cross-origin`
  * `Permissions-Policy: camera=(), microphone=(), geolocation=()`
* **Cookie Protection**: Authentication tokens (`access_token`, `refresh_token`) use `HttpOnly`, `Secure`, and `SameSite=Lax` cookies.
* **Health Probes**: Liveness/readiness probe available at `/api/health` for Docker / Kubernetes container orchestrators.
* **Middleware Route Protection**: Centralized route authentication guards in [src/middleware.ts](file:///Users/ihor/Desktop/dash-stack/frontend/src/middleware.ts).

---

## 🧪 7. Testing Strategy & Quality Gates

The test suite is built on **Vitest** + **React Testing Library** + **jsdom**:

```text
Unit & Action Tests       ➔  Pure business logic, schemas, action builders, utilities
Component & Hook Tests    ➔  Form submissions, custom hooks, user event interactions
Widget Integration Tests  ➔  Composite tables, kanban drag-and-drop, switcher UI
```

### Running Tests:
```bash
# Run all tests once
npm run test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

---

## 🚀 8. Automated CI/CD Quality Pipeline

Every pull request and push to `dev`/`main` must pass the 6-step automated validation gate:

```text
  ┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
  │  1. TypeScript  │────►│  2. ESLint 9    │────►│  3. Steiger FSD │
  │ (tsc --noEmit)  │     │   (eslint .)    │     │ (steiger ./src) │
  └─────────────────┘     └─────────────────┘     └─────────────────┘
                                                           │
                                                           ▼
  ┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
  │  6. Standalone  │◄────│  5. Vitest Suite│◄────│  4. Prettier    │
  │  (next build)   │     │ (327 tests pass)│     │(prettier --check│
  └─────────────────┘     └─────────────────┘     └─────────────────┘
```

To run the entire pipeline locally before pushing:
```bash
npm run validate
```
