# TD-008: Розкладка модулів backend не уніфікована

- Статус: needs-decision
- Область: backend (`learning`, `vocab`, інші модулі), шари `domain`, `application`, `presentation`
- Виявлено: 2026-12-15, під час опису правил розкладки в [docs/module-layout.md](../module-layout.md)
- Порушує правило проєкту: ні (правило не порушене, але однакові речі названо по-різному; це смак і консистентність)

Частково закриває [TD-003](TD-003-module-docs.md): документ правил є, але кілька назв ще треба вирішити.

## Проблема

Правила з [docs/module-layout.md](../module-layout.md) описують один порядок, але в коді є три місця, де модулі розходяться між собою.

## Де

1. **Дві назви для однакової папки:**
   - `presentation/dto/`: `auth`, `invitation`, `label`, `organization`, `task`, `user`, `learning/application/dto`;
   - `presentation/dtos/`: `vocab/presentation/dtos`.
   - Аналогічно в домені: `learning/domain/constant/` (одна) і `vocab/domain/constants/`, `vocab/application/constants/` (множина).
2. **Дві папки `maintenance`:**
   - `learning/maintenance/`: cleanup-джоби, `bootstrap-learning-platform-admin.ts`, `build-learning-graphql-schema.ts`, `run-learning-maintenance-command.ts`. Ця папка лежить у корені модуля, поза шарами.
   - `learning/infrastructure/maintenance/` існує паралельно.
3. **Плоскі спільні файли в `learning/application/`** залишилися після групування за піддоменами (PR #173–#177): `learning-user-operation-receipt`, `learning-topic-ownership`, `learning-command-fields`, `learning-authoring-operation`, `learning-authoring-receipt`, `learning-topic-draft-membership`. Їх лишили свідомо, бо їх використовують кілька піддоменів. Але в `vocab` такого розподілу немає, тож порівняння між модулями незручне.

Додатково (гострий кут, не структура): `backend/src/metadata.ts` (git-ignored, генерується Nest Swagger plugin) зберігає шляхи до GraphQL DTO. Після переміщення файлів старі шляхи там не оновлюються сам, `type-check` падає з TS2307. Зараз це виправляється вручну.

## Чому це погано

- Новачок не знає, чи `dto` і `dtos` означають різне. Пошук по `dto/` не знаходить `dtos/`.
- Два `maintenance` пишуть один і той самий код в різні місця, і не зрозуміло, який правильний.
- Правило «один піддомен — одна папка» в `learning` виконане, у `vocab` — ні. Перевірити "одна папка в шарі" автоматично зараз не можна.

## Пропозиція

1. Вибрати одну назву: `dto` і `constants` (більшість). Перейменувати `vocab/presentation/dtos` → `dto` і `learning/domain/constant` → `constants`. Це чистий rename з оновленням імпортів, як у PR #178.
2. Перенести `learning/maintenance/*` в `learning/infrastructure/maintenance/` (CLI-команди, що запускають інфраструктуру, можна лишити в `infrastructure`; якщо вони читають HTTP або GraphQL, то в `presentation`). Вирішити, куди йде кожен файл, перед переміщенням.
3. Плоскі спільні файли в `learning/application/` залишити, але записати в `docs/module-layout.md` явний список «спільних» файлів, щоб не обговорювати це щоразу.
4. Для `metadata.ts`: або додати скрипт, що перевіряє шляхи після переміщення, або залишити як відомий крок (вже описаний у `docs/module-layout.md`, розділ «Перевірка»).

Рішення потрібне по пункту 1 (назви папок) і по пункту 2 (куди переносити `maintenance`). Пункти 3 і 4 не потребують рішення.

## Обсяг і ризики

- Пункт 1: rename `vocab/presentation/dtos` і `learning/domain/constant`. Ризик: низький, тільки імпорти. Перевірка: `tsc`, `jest`, `knip` (baseline без змін).
- Пункт 2: переміщення 4–5 файлів у `learning` і оновлення `metadata.ts`, якщо це GraphQL-файли. Ризик: середній (перевірити, що cron-джоби й CLI-команди реєструються в DI після переміщення).
- Пункти 3 і 4: без змін коду.
- Не робимо в межах TD-008: переміщення файлів у `vocab` (це [TD-006](TD-006-vocab-review-remainder.md)).
