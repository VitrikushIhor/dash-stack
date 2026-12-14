# 06. Фронтенд: SSR + TanStack Query

FSD-структура (`app → views → widgets → features → entities → shared`) і Steiger лишаються. Змінюється один
аспект — **як серверні дані потрапляють у клієнтський кеш**.

## 6.1 Проблема зараз

- Server Components отримують дані через `cache()` + `serverApi` і передають їх **пропсами**.
- У 7 місцях пропси стають `initialData` для `useQuery`, в інших просто рендеряться (`PublicDeckCatalog`).
- Наслідки: два джерела правди; `invalidateQueries` не оновлює екрани на пропсах; `initialData` ігнорується,
  якщо ключ уже є в кеші після клієнтської навігації.

## 6.2 Цільовий патерн

```mermaid
flowchart LR
    subgraph Server["Next.js server (на кожен запит)"]
        P["page.tsx (RSC)"] -->|"qc = getQueryClient()"| PF["await qc.prefetchQuery(deckQueries.detail(id))"]
        PF --> DH["dehydrate(qc)"]
    end
    DH -->|"HTML + стан кешу"| HB["HydrationBoundary"]
    subgraph Client["Браузер"]
        HB --> C["useQuery(deckQueries.detail(id))<br/>дані вже в кеші, без запиту"]
        M["useMutation"] -->|"invalidateQueries(deckQueries.all)"| C
    end
```

Одне джерело правди — кеш TanStack Query. Ті самі `queryOptions` використовують сервер і клієнт.

### `getQueryClient`

```ts
// frontend/src/shared/api/query-client.ts
import { QueryClient, defaultShouldDehydrateQuery, isServer } from '@tanstack/react-query'
import { ApiError } from './http/api-error'

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000, // > 0, щоб клієнт не перезапитував одразу після гідрації
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.statusCode < 500) && failureCount < 3,
      },
      dehydrate: {
        // віддаємо на клієнт і pending-запити — працює зі стрімінгом і Suspense
        shouldDehydrateQuery: (q) => defaultShouldDehydrateQuery(q) || q.state.status === 'pending',
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined

export function getQueryClient() {
  if (isServer) return makeQueryClient() // новий на кожен серверний запит — кеш не протікає між користувачами
  browserQueryClient ??= makeQueryClient()
  return browserQueryClient
}
```

`retry` більше не повторює 4xx (зараз повторюються й 401/403/404).

### `queryOptions` у entities

```ts
// frontend/src/entities/deck/api/deck-queries.ts
import { queryOptions } from '@tanstack/react-query'
import { deckApi } from './deck-api'

export const deckQueries = {
  all: () => ['deck'] as const,
  detail: (id: string) =>
    queryOptions({
      queryKey: [...deckQueries.all(), 'detail', id] as const,
      queryFn: ({ signal }) => deckApi.getById(id, signal),
    }),
  catalog: (filters: CatalogFilters) =>
    queryOptions({
      queryKey: [...deckQueries.all(), 'catalog', filters] as const,
      queryFn: ({ signal }) => deckApi.searchPublic(filters, signal),
      staleTime: 60_000,
    }),
}
```

`deckApi` має однаковий інтерфейс на сервері й клієнті: на сервері — `serverApi` (Bearer з cookies), у браузері —
BFF-проксі. Вибір реалізації — через `isServer` у `shared/api`.

### Сторінка

```tsx
// frontend/src/views/vocab/ui/catalog-page.tsx (RSC)
export async function CatalogPage({ searchParams }: Props) {
  const filters = await vocabCatalogSearchParamsCache.parse(searchParams)
  const qc = getQueryClient()
  await qc.prefetchQuery(deckQueries.catalog(filters))

  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <PublicDeckCatalog filters={filters} />
    </HydrationBoundary>
  )
}

// widgets/deck-catalog/ui/public-deck-catalog.tsx ('use client')
export function PublicDeckCatalog({ filters }: { filters: CatalogFilters }) {
  const { data } = useQuery(deckQueries.catalog(filters))
  …
}
```

## 6.3 Правила

1. Сервер **не передає дані пропсами** у клієнтські компоненти, якщо ці дані потім змінюються мутаціями.
   Виняток — статичні дані сторінки (SEO-метадані).
2. Ключі — тільки з фабрик `*Queries`, ніколи вручну.
3. Мутація інвалідовує **ієрархічний** ключ (`deckQueries.all()`), а не перелічує точні ключі.
4. Помилки на сервері: `prefetchQuery` не кидає — сторінка перевіряє `qc.getQueryState(key)?.error` і показує
   `PageErrorHandler`, як зараз.
5. Публічні сторінки каталогу й колод — додатково кешуються на рівні Next (`fetch(..., { next: { revalidate: 60, tags: ['catalog'] } })`)
   і інвалідовуються `revalidateTag('catalog')` з Route Handler, який викликає бекенд за подією `content.deck.published`.

## 6.4 Порядок міграції

1. `getQueryClient` + переписати `QueryProvider` на нього.
2. Пілот: каталог і сторінка колоди.
3. Решта сторінок по одному widget за PR, видаляючи `initialData`-пропси.
4. ESLint-правило `@tanstack/eslint-plugin-query` (`exhaustive-deps`, `stable-query-client`).
