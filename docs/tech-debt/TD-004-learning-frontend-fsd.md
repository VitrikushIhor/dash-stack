# TD-004: Фронтенд Learning лежить цілком у `views/learning`

- Статус: planned (епік «Learning frontend → FSD», 10 PR)
- Область: frontend, `src/views/learning`
- Виявлено: 2026-12-12, рев'ю (`origin/dev` @ `c022c822`)
- Порушує правило проєкту: так — `.agents/rules/frontend.md` §9, `frontend/ARCHITECTURE.md:77`, ADR-0010:32

## Проблема

Увесь фронтенд Learning — один слайс `views/learning` (148 файлів: `api` 33, `model` 42, `ui` 48, решта тести). Шарів `entities` / `features` / `widgets` для learning немає; ззовні слайс імпортує лише `@/entities/user`. У views живуть GraphQL-транспорт і codegen, запити й мутації, Zod-схеми (997 рядків), редактори тестів і топіків, плеєр, каталог, бібліотеки.

## Чому це погано

- `views` має лише збирати екран із нижчих шарів; бізнес-логіка, запити й мутації — у `features` / `entities` (frontend.md §9, Logic Placement).
- Редактор і плеєр в одному слайсі — немає меж між сценаріями; ADR-0010:32 прямо вимагав винести спільне відображення питань нижче.
- `lint:fsd` (steiger) цього не ловить: в одному слайсі не буває крос-імпортів — лінтер зелений саме через відсутність декомпозиції.

## Рішення (узгоджено)

- Лише перенесення (`git mv` + імпорти + public API), без зміни поведінки й тестів.
- Одна сутність `entities/learning`; GraphQL-транспорт і codegen — `shared/api/learning-graphql`.
- Фічі: `learning-catalog-filters`, `create-learning-test`, `create-learning-topic`, `take-learning-test`, `study-learning-topic`, `edit-learning-test`, `edit-learning-topic`, `delete-learning-topic`.
- Віджети: `learning-catalog`, `learning-owned-library`, `learning-topic-editor`.
- `views/learning` — лише сторінки, skeletons і page-хуки.

## План PR

0. Цей реєстр техборгу.
1. ADR-0012 «Learning frontend FSD decomposition».
2. `shared/api/learning-graphql` (транспорт, operations, generated, `codegen.ts`).
3. `entities/learning` — model + lib.
4. `entities/learning` — api + queries.
5. `entities/learning` — спільні UI та UX-хуки.
6. Фільтри каталогу + створення тесту / топіка.
7. Плеєр тесту + сторінка топіка.
8. Редактор тесту.
9. Редактор топіка + видалення + віджети.
10. Тонкі `views`, `ARCHITECTURE.md`, запобіжник від повторення.

Знахідки, які свідомо не виправляємо в епіку: [TD-005](TD-005-learning-followups.md).
