# Розкладка коду по модулях

Цей документ описує, як розподіляти код backend- і frontend-модулів: по яких шарах, папках і піддоменах, і як називати файли. Приклади взяті з реального коду (`backend/src/learning`, `backend/src/vocab`).

Правила для backend задає [.agents/rules/backend.md](../.agents/rules/backend.md), для frontend — [.agents/rules/frontend.md](../.agents/rules/frontend.md) і [frontend/ARCHITECTURE.md](../frontend/ARCHITECTURE.md). Тут — практичний порядок: куди покласти новий файл і як його назвати.

Невідповідності між модулями, які ще не вирівняні, зафіксовані в [TD-008](tech-debt/TD-008-module-layout-inconsistencies.md).

## Backend

### 1. Шари модуля

Кожен модуль (`src/<module>/`) має чотири шари. Залежності йдуть тільки всередину:

```
presentation → application → domain
infrastructure → application → domain
```

| Шар | Що тут лежить | Чого тут немає |
|---|---|---|
| `domain/` | сутності з поведінкою, value objects, політики, доменні події, доменні помилки | NestJS, Prisma, HTTP, DTO |
| `application/` | use-cases, commands, queries, порти (інтерфейси), read models, валідація команд, DTO застосунку | Prisma, HTTP, `@nestjs/common` exceptions |
| `infrastructure/` | реалізації портів: Prisma-репозиторії, сховища, інтеграції, cron-джоби, security-адаптери | бізнес-правила |
| `presentation/` | REST/GraphQL-контролери, резолвери, HTTP-DTO, guards, mappers в HTTP-відповіді | бізнес-логіка, прямі виклики Prisma |

Тести лежать у `tests/` модуля: `tests/unit/<шар>/` і `tests/integration/`. Структура `tests/unit/` дзеркалить шари.

### 2. Як ділити шар на папки

Усередині шару код групуємо **за піддоменом**, а не за типом файлу на верхньому рівні. Піддомен — це частина продукту з окремим сценарієм (наприклад, `catalog`, `player`, `authoring`, `media`, `content-moderation`).

Приклад із `learning`:

```
learning/application/
├── use-cases/
│   ├── catalog/                 піддомен
│   │   └── search-learning-test-catalog.use-case.ts
│   ├── player/
│   └── content-moderation/
├── commands/
│   └── catalog/
│       └── search-learning-test-catalog.command.ts
├── ports/
│   └── catalog/
│       └── learning-test-catalog.reader.port.ts
├── validation/
│   └── catalog/
│       └── search-learning-test-catalog.schema.ts
└── dto/
    └── catalog/
```

Правила:

- **Один піддомен — одна папка в кожному шарі.** Use-case, його command, порт і схема валідації одного сценарію лежать у папках з однаковою назвою. Так, знайшовши use-case, одразу знаходиш його команду і схему.
- **`domain/` не дробимо за піддоменом**, якщо правила спільні. У `learning/domain` папки за змістом: `tests/`, `topics/`, `questions/`, `scoring/`, `policies/`. Папки `domain/moderation/` і `domain/platform/` там є, бо доменні правила цих піддоменів окремі. Їхні назви не збігаються з `content-moderation` і `platform-administration` в application/infrastructure/presentation (див. [TD-008](tech-debt/TD-008-module-layout-inconsistencies.md)).
- **Спільні хелпери шару лишаємо плоско** в корені папки шару (або в корені `validation/`), якщо їх використовують кілька піддоменів. Приклад: `learning-command-fields.ts`, `learning-identifier-limits.ts`. Не створюй папку `shared/` для одного файлу.
- **Файл переїжджає в піддомен**, коли його використовує один піддомен. Якщо його імпортують два і більше, лишаємо плоско.
- **Не створюємо глобальні `controllers/` і `services/` на рівні проєкту** (заборонено правилом backend).

### 3. Суфікси імен файлів

Назва файлу = `<дія або сутність>.<роль>.ts`. Роль (суфікс) каже, що це за файл, а папка — де він живе. Імена файлів у `kebab-case`.

| Суфікс | Шар | Приклад | Що всередині |
|---|---|---|---|
| `.use-case.ts` | application | `search-learning-test-catalog.use-case.ts` | один сценарій, один клас |
| `.command.ts` | application | `search-learning-test-catalog.command.ts` | тип вхідних даних use-case |
| `.port.ts` | application | `learning-test-catalog.reader.port.ts` | інтерфейс (`...Port`) для зовнішньої залежності |
| `.repository.port.ts` | application | `learning-*.repository.port.ts` | порт-репозиторій (запис і читання агрегата) |
| `.reader.port.ts` | application | `learning-test-catalog.reader.port.ts` | порт читання для query-сценаріїв (read models) |
| `.schema.ts` | application | `search-learning-test-catalog.schema.ts` | Zod-схема валідації команди |
| `.read-model.ts` | application | `*.read-model.ts` | тип відповіді для читання (не доменна сутність) |
| `.dto.ts` | application / presentation | `*.dto.ts` | тип даних між шарами (не HTTP-тіло) |
| `.exception.ts` | domain / application | `*.exception.ts` | доменна помилка (через `domain.exception.ts`) |
| `.policy.ts` | domain | `*.policy.ts` | правило, яке не належить одній сутності |
| `.vo.ts` | domain | `*.vo.ts` | value object з інваріантом |
| `.repository.ts` | infrastructure | `prisma-*.repository.ts` | реалізація `...Port` через Prisma |
| `.mapper.ts` | presentation / infrastructure | `*.mapper.ts` | явне перетворення між шарами |
| `.controller.ts` | presentation | `*.controller.ts` | REST-контролер, без бізнес-логіки |
| `.resolver.ts` | presentation | `*.resolver.ts` | GraphQL-резолвер, без бізнес-логіки |
| `.guard.ts`, `.decorator.ts`, `.interceptor.ts` | presentation | `*.guard.ts` | HTTP-обгортки |
| `.module.ts` | корінь модуля | `learning.module.ts` | NestJS-модуль і DI-провайдери |
| `.spec.ts` | tests | `*.use-case.spec.ts` | unit-тест, дзеркалить шлях файлу |

Правила імені:

- Use-case називаємо дієсловом: `create-*`, `publish-*`, `search-*`, `remove-*`. Один use-case = один сценарій.
- Command має ту саму назву, що й use-case (`create-test.use-case.ts` → `create-test.command.ts`).
- Порт — `...Port` у коді і `.port.ts` у файлі. Інтерфейси з префіксом `I` заборонені.
- Тест має назву файлу, який тестує: `search-learning-test-catalog.use-case.spec.ts`.

### 4. Шар presentation

У `presentation/` папки залежать від транспорту:

- REST: `presentation/controllers/`, `presentation/dto/` (HTTP-тіла і відповіді), `presentation/guards/`, `presentation/mappers/`.
- GraphQL: `presentation/graphql/` (резолвери, GraphQL DTO). Якщо модуль має кілька підмодулів, групуємо їх так само, як в `application/`: `graphql/content-moderation/`, `graphql/platform-administration/`.
- Окремий HTTP-шар learning: `presentation/http/` (контролери медіа-завантаження, інтерцептори).

Назви папок `dto` і `dtos` зараз використовуються обидві. Який варіант єдиний — рішення ще не прийнято, див. TD-008.

### 5. Приклад: додаємо новий піддомен `reviews` у `learning`

1. `domain/reviews/` — правила відгуків, якщо вони окремі від існуючих доменних папок.
2. `application/use-cases/reviews/create-review.use-case.ts` і `application/commands/reviews/create-review.command.ts`.
3. `application/validation/reviews/create-review.schema.ts`.
4. `application/ports/reviews/learning-review.repository.port.ts`.
5. `infrastructure/persistence/reviews/prisma-learning-review.repository.ts`.
6. `presentation/graphql/reviews/create-review.resolver.ts`.
7. `tests/unit/application/create-review.use-case.spec.ts` і, за потреби, `tests/integration/`.
8. Після змін: `pnpm --filter backend type-check`, `lint`, `test`, `build`, і `pnpm knip` (baseline має не рости).

## Frontend

Frontend організовано за Feature-Sliced Design: `app → views → widgets → features → entities → shared`. Нижчий шар не імпортує вищий, а одного рівня — не імпортує один одного.

- Кожен слайс експортує публічний API через `index.ts` (для клієнта) або `server.ts` (для сервера).
- Сегменти слайсу: `ui/`, `model/`, `api/`, `lib/`, `config/`. Логіка форм — у `model/use-*-form.ts`, UI — у `ui/`.
- Файли в `kebab-case`, типи — `type`, а не `interface`, `enum` заборонено.
- Початок розкладки — референсні модулі `auth`, `organization`, `label`. Новий модуль має відповідати їхній структурі.
- Суфікси: `*.server.ts`, `*.action.ts`, `*.test.tsx`, `*-query-keys.ts`.

Детальніше: [frontend/ARCHITECTURE.md](../frontend/ARCHITECTURE.md) і [ADR-0012](adr/0012-learning-frontend-fsd-decomposition.md).

## Перевірка

Розкладку перевіряємо інструментами, а не на око:

- `pnpm --filter backend type-check` і `pnpm --filter backend lint`: імпорти між шарами і dependency rule.
- `pnpm knip`: незайняті файли й експорти (baseline: backend 1 файл / 30 експортів / 118 типів; frontend 11 / 93).
- `pnpm lint:fsd` (steiger) у frontend: порушення FSD і крос-імпорти.
- Після переміщення файлів: `grep` на старі шляхи, зокрема у `backend/src/metadata.ts` (git-ignored, генерується Nest Swagger plugin). Якщо там залишилися старі шляхи, `type-check` впаде з TS2307.
