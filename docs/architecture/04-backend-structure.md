# 04. Структура бекенду

## 4.1 Цільове дерево

```text
backend/src/
├── main.ts                    # api: HTTP + GraphQL
├── worker.ts                  # BullMQ-процесори, cron (repeatable jobs)
├── relay.ts                   # outbox relay (1 активний екземпляр)
├── realtime.ts                # WebSocket gateway (чат, статуси джобів)
├── app.module.ts              # збирає модулі для api
│
├── shared-kernel/             # типи без логіки, без залежностей від Nest/Prisma
│   ├── ids.ts                 # branded UserId, OrgId, DeckId …
│   ├── org-role.ts            # OrgRole (зараз у organization/domain/enums)
│   ├── current-user.ts        # CurrentUser, TenantContext
│   ├── domain-event.ts
│   ├── errors.ts              # DomainError, NotFound, Forbidden …
│   └── index.ts
│
├── platform/                  # інфраструктура, спільна для всіх модулів
│   ├── config/                # зараз common/configs
│   ├── database/              # PrismaService, UnitOfWork, read replica
│   ├── events/                # defineIntegrationEvent, @IntegrationEventHandler, EventBus
│   ├── outbox/                # OutboxWriter, relay, inbox
│   ├── queue/                 # BullMQ root config, назви черг
│   ├── cache/                 # CacheService (Redis), теги інвалідації
│   ├── security/              # глобальний JwtAuthGuard, @Public(), CSRF guard
│   ├── throttling/            # єдиний throttler storage (Redis)
│   ├── observability/         # OpenTelemetry, метрики, pino
│   └── http/                  # фільтри помилок, pagination, interceptors
│
└── modules/
    ├── identity/
    ├── organization/
    ├── content/
    ├── study/
    ├── assessment/
    ├── courses/
    ├── classroom/
    ├── booking/
    ├── communication/
    ├── ai/
    └── media/
```

Кожен модуль зберігає поточну гексагональну структуру з `backend/ARCHITECTURE.md` і отримує дві нові речі:

```text
modules/content/
├── contracts/                 # ПУБЛІЧНИЙ API модуля — тільки це можна імпортувати ззовні
│   ├── content-catalog.facade.ts
│   ├── events/
│   │   ├── deck-published.event.ts
│   │   └── deck-forked.event.ts
│   └── index.ts
├── domain/
├── application/
│   ├── use-cases/
│   ├── handlers/              # споживачі integration events інших модулів
│   └── ports/
├── infrastructure/
├── presentation/
│   ├── http/                  # REST-контролери
│   └── graphql/               # resolvers (лише там, де GraphQL)
├── content.module.ts
└── index.ts                   # export { ContentModule } + re-export contracts
```

## 4.2 Правила залежностей і їх автоматична перевірка

| Хто | Може імпортувати | Не може |
|---|---|---|
| `shared-kernel` | нічого | усе |
| `platform/*` | `shared-kernel` | `modules/*` |
| `modules/X/domain` | `shared-kernel`, свій `domain` | Nest, Prisma, `platform`, інші модулі |
| `modules/X/application` | свій `domain`, `shared-kernel`, `platform` (порти), `modules/Y/contracts` | чужі `domain/application/infrastructure/presentation` |
| `modules/X/infrastructure` | свої `application`/`domain`, `platform` | чужі модулі, крім `contracts` |
| `modules/X/presentation` | свій `application`, `shared-kernel`, `platform/security` | чужі модулі, Prisma |

Перевіряє **dependency-cruiser** у CI (працює з TS path aliases і будує граф):

```js
// backend/.dependency-cruiser.cjs
module.exports = {
  forbidden: [
    {
      name: 'no-cross-module-internals',
      comment: 'Інші модулі доступні лише через contracts/',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/([^/]+)/',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/contracts/', '^src/modules/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/domain/' },
      to: { path: ['^src/platform/', 'node_modules/@nestjs', 'node_modules/@prisma', 'node_modules/nestjs-prisma'] },
    },
    {
      name: 'platform-does-not-know-modules',
      severity: 'error',
      from: { path: '^src/platform/' },
      to: { path: '^src/modules/' },
    },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: { tsConfig: { fileName: 'tsconfig.json' }, doNotFollow: { path: 'node_modules' } },
};
```

```jsonc
// backend/package.json → scripts
"arch:check": "depcruise src --config .dependency-cruiser.cjs",
"arch:graph": "depcruise src --config .dependency-cruiser.cjs --output-type dot | dot -T svg > ../docs/architecture/deps.svg"
```

У `ci.yml`, job `lint-backend`, додається крок `pnpm --filter backend run arch:check`.

Path aliases замість `../../../`:

```jsonc
// backend/tsconfig.json
"paths": {
  "@shared-kernel": ["./src/shared-kernel/index.ts"],
  "@platform/*": ["./src/platform/*"],
  "@modules/*": ["./src/modules/*"]
}
```

## 4.3 Безпека за замовчуванням

Зараз `JwtAuthGuard` імпортується з `auth/presentation/guards` у кожен контролер кожного модуля. Ціль:

```ts
// platform/security/security.module.ts
@Module({
  providers: [
    { provide: APP_GUARD, useClass: CsrfOriginGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },     // усе закрито за замовчуванням
    { provide: APP_GUARD, useClass: TenantRoleGuard },  // читає @RequireTenantRole()
    { provide: APP_GUARD, useClass: ThrottlerGuard },   // одне сховище лічильників (Redis)
  ],
})
export class SecurityModule {}

// відкриті маршрути явно позначені
@Public()
@Get('catalog')
search(@Query() q: SearchPublicDecksDto) { … }
```

Перевагу видно одразу: забутий guard більше не означає відкритий endpoint.

## 4.4 DI-токени

- `Symbol` замість рядків: `export const DECK_REPOSITORY = Symbol('DECK_REPOSITORY')`.
- Або абстрактний клас як токен (`abstract class DeckRepository`) — тоді не потрібен `@Inject()`, і тип
  перевіряється компілятором. Для портів усередині модуля це найзручніше.
- Модуль **не експортує** репозиторії й конкретні Prisma-класи (зараз `AuthModule` експортує
  `PrismaUserRepository`, а `StorageModule` позначений `@Global`). Експортуються лише токени фасадів.

## 4.5 Інші технічні рішення

- **TypeScript strict.** У `tsconfig.json` зараз `strictNullChecks: false` і `noImplicitAny: false`. Вмикати
  поступово: `strict: true` для нових модулів через окремий `tsconfig.strict.json` + `@ts-expect-error` бюджет,
  потім для старих.
- **Помилки.** Доменні помилки з `shared-kernel/errors.ts` мапляться у HTTP/GraphQL одним фільтром
  (`DomainExceptionFilter` уже є) — модулі не кидають `HttpException`.
- **Конфіг.** Валідація env у одному місці (зараз `validateAuthEnvironment` перевіряє лише auth) — Zod-схема на
  весь конфіг, падіння на старті при помилці.
- **CQRS.** `@nestjs/cqrs` не потрібен: use case-класи вже є, а шина команд додає непрямість без користі. Для
  подій — власний `platform/events` (п. 03).

## 4.6 Міграція з поточної структури (без big bang)

Кожен крок — окремий PR, тести зелені після кожного.

| Крок | Що робимо | Ризик |
|---|---|---|
| 1 | Додати `shared-kernel` (`OrgRole`, `CurrentUser`, `TenantContext`), перенаправити імпорти | Низький, механічний |
| 2 | `platform/security`: глобальний `JwtAuthGuard` + `@Public()`; прибрати `@UseGuards(JwtAuthGuard)` з контролерів | Середній: e2e тести на публічні маршрути обов'язкові |
| 3 | Перенести модулі в `modules/` + aliases (`git mv`, без змін логіки) | Низький |
| 4 | `contracts/` для Organization і Media; виправити 4 порушення з таблиці у 02 | Середній |
| 5 | Ввімкнути dependency-cruiser у CI (спочатку `warn`, після кроку 4 — `error`) | Низький |
| 6 | Розділити `vocab` на `content` і `study` | Середній, найбільший модуль |
| 7 | `invitation` всередину `organization`, `user` всередину `identity` | Низький |
