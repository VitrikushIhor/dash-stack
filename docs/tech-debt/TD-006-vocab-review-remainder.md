# TD-006: Vocab — залишок рев'ю

- Статус: open
- Область: backend `backend/src/vocab`, frontend vocab-фічі
- Виявлено: 2026-12-13, рев'ю Vocab (`origin/dev` @ `eef2345c`)
- Порушує правило проєкту: частково (позначено в кожному пункті)

Рев'ю Vocab почато, але не завершено. Нижче — що вже знайдено і що ще не перевірялось.

## Знайдено

| # | Проблема | Де | Правило / смак |
|---|---|---|---|
| 1 | Use-case кидає `BadRequestException` з `@nestjs/common` замість доменного винятку з `common/exceptions/domain.exception.ts` | `backend/src/vocab/application/use-cases/search-unsplash-photos.use-case.ts:1,20` | порушення backend.md §2 (DOMAIN EXCEPTIONS) |
| 2 | Nest-овий `BadRequestException` у presentation: відповідь може відрізнятися за форматом від доменних помилок | `presentation/dtos/match-request.dto.ts`, `presentation/mappers/match-request.mapper.ts` | допустимо для шару, звірити з глобальним фільтром |
| 3 | DI-токени портів рядками (41 `@Inject('…Port')` у vocab) | `backend/src/vocab/**` | див. [TD-001](TD-001-di-string-tokens.md) |

Чисто за швидким скануванням: Prisma не протікає за межі `infrastructure`; в unit-тестах немає `any`; винятки домену беруться з `common/exceptions`.

## Ще не перевірено

- Контролери (`presentation/controllers`, 8 файлів) і DTO (24 файли): валідація, Response DTO замість сутностей, відсутність бізнес-логіки.
- Репозиторії в `infrastructure/persistence`: N+1, `include`/`raw where` не виходять за `infrastructure`, транзакції й рівні ізоляції для критичних операцій.
- Фронтенд vocab-фічі (`manage-deck`, `manage-flashcard`, `study-vocab`, `import-flashcards`, `export-flashcards`, `reorder-flashcards`, `vocab-filters`) і віджети `deck-*`, `vocab-*`: відповідність референсним модулям (`auth`, `organization`, `label`), FSD-ізоляція, `nuqs` у 3 файли, ключі React Query через фабрику.
- E2E `vocabulary-critical-flows.spec.ts`: покриття критичних сценаріїв.

## Рішення

Не прийнято. Після завершення рев'ю — розкласти знахідки на малі PR (пункт 1 — найменший і першим).
