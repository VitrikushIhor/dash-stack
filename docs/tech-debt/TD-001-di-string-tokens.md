# TD-001: DI-токени портів рядками

- Статус: open
- Область: backend, усі модулі (почати з `vocab`)
- Виявлено: 2026-12-12, рев'ю Vocab (`origin/dev` @ `c022c822`)
- Порушує правило проєкту: опосередковано — магічні рядки (Sonar), правило backend.md про порти не задає форму токена

## Проблема

Порти реєструються і впроваджуються через рядкові літерали, які дублюються між модулем і кожним use-case:

```ts
// vocab.module.ts
{ provide: 'DeckRepositoryPort', useExisting: PrismaDeckRepository }
// *.use-case.ts
@Inject('DeckRepositoryPort') private readonly decks: DeckRepositoryPort
```

## Де

- `backend/src/vocab/vocab.module.ts` — 9 рядкових `provide`, ще 4 рядки в `exports`.
- `@Inject('...Port')` по модулях: vocab 41, auth 40, task 14, organization 11, invitation 5, label 4, storage 2, user 2 — **119 місць**.
- `'DeckRepositoryPort'` — 20 повторів в одному модулі.
- `MatchClockPort` зареєстровано інлайн: `{ provide: 'MatchClockPort', useValue: { now: () => new Date() } }` — адаптер без класу в `infrastructure`.

Для порівняння learning: `backend/src/learning/application/ports/learning-media-tokens.ts` (`LEARNING_MEDIA_TOKENS` як `as const`), решта портів — класові провайдери / `useFactory`.

## Чому це погано

- Помилка в рядку не ловиться TypeScript — падає лише в рантаймі при старті DI.
- Немає зв'язку «токен ↔ тип порту»: можна заінжектити `'DeckRepositoryPort'` у поле типу `FlashcardRepositoryPort`.
- Перейменування порту — пошук по рядках, а не rename.
- Sonar: дубльовані рядкові літерали (S1192).

## Пропозиція

1. На модуль — один файл токенів поруч із портами, як у learning:
   `application/ports/vocab.tokens.ts` → `export const VOCAB_TOKENS = { DECK_REPOSITORY: Symbol('DeckRepositoryPort'), ... } as const`.
   (`Symbol` замість рядка — неможлива випадкова колізія між модулями.)
2. `@Inject(VOCAB_TOKENS.DECK_REPOSITORY)` в use-case-ах, той самий токен у `provide`/`exports`.
3. `MatchClockPort` → клас `SystemMatchClock` в `infrastructure/`.
4. Інші модулі — окремими PR, по одному модулю, без змін поведінки.

Альтернатива: порти як `abstract class` (тоді клас = токен, `@Inject` не потрібен). Чистіше для DI, але ламає конвенцію «порт = interface у `*.port.ts`» — потребує рішення / ADR.

## Обсяг і ризики

Механічний рефакторинг, поведінка не змінюється. Ризик — забути токен у `exports` для модулів-споживачів (`auth` використовує vocab-порти для стирання акаунта). Перевірка: `pnpm --filter backend validate` + інтеграційні тести (піднімають реальний DI-контейнер).
