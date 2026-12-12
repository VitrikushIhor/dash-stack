# TD-002: Шляхи REST API захардкоджені в `*-api.ts`

- Статус: open
- Область: frontend, `entities/*/api` (почати з `deck` і `vocab`)
- Виявлено: 2026-12-12, рев'ю Vocab (`origin/dev` @ `c022c822`)
- Порушує правило проєкту: ні напряму (frontend.md §2 вимагає `ROUTES` для сторінок і фабрики для query-ключів, про API-шляхи нічого) — але це той самий принцип «no magic strings»

## Проблема

Кожен метод API-клієнта збирає URL шаблонним рядком:

```ts
client.get<StudyCard[]>(`/v1/vocab/decks/${deckId}/study`, ...)
```

Немає єдиного місця, де видно всі ендпоінти модуля; той самий префікс повторюється десятки разів.

## Де

- `entities/deck/api/deck-api.ts` — 13 шляхів, `flashcard-api.ts` — 4, `unsplash-api.ts` + `unsplash-api.server.ts` — однаковий шлях двічі.
- `entities/vocab/api/vocab-api.ts` — 10 шляхів.
- `features/export-flashcards/model/export-deck.ts:31` — шлях зібраний вручну разом із `/api/proxy`, в обхід клієнта.
- Еталонні модулі роблять так само (`entities/label/api/label-api.ts`, `entities/organization/api/organization-api.ts`) — це загальна практика фронту, не лише vocab.
- Непослідовність: тільки vocab додає `/v1` на клієнті; `organization`/`label` — без версії.
- `encodeURIComponent` є лише в `export-deck.ts`; в інших шляхах id підставляється як є.

## Пропозиція

Фабрика ендпоінтів на кожну сутність — за тим самим патерном, що й фабрика query-ключів (`*-query-keys.ts`), поруч із нею в `api/`:

```ts
// entities/deck/api/deck-endpoints.ts
const base = '/v1/vocab/decks'
export const deckEndpoints = {
  list: base,
  public: `${base}/public`,
  detail: (id: string) => `${base}/${encodeURIComponent(id)}`,
  metadata: (id: string) => `${deckEndpoints.detail(id)}/metadata`,
  study: (id: string) => `${deckEndpoints.detail(id)}/study`,
} as const
```

- **Не** в `shared/config` (як `ROUTES`): `shared` не має знати про доменні сутності; ендпоінти — частина API сегмента слайсу.
- Клієнтський і серверний API (`*-api.ts` / `*-api.server.ts`) беруть шлях з однієї фабрики.
- Назва: «endpoints factory» / «API path builder». Не «сервіс» — це чисті функції без стану.

## Відкриті питання

- Де живе версія `/v1`: у кожній фабриці, чи в базовому URL `apiClient` / проксі (тоді всі модулі однакові)?
- Чи робимо для всіх сутностей одразу, чи тільки при наступних змінах у модулі (boy-scout)?

## Обсяг і ризики

Механічний рефакторинг, тести API (`deck-api.test.ts`) перевіряють точні рядки — лишаються зеленими без змін. Окремий PR на сутність.
