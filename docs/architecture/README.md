# Цільова архітектура dash-stack

> Статус: пропозиція (Proposed) · Дата: 2026-12-14 · Базується на `main` @ `e7b5903`

Цей розділ описує, **якою має стати система**, а не лише що в ній є зараз. Документи спираються на реальний код
(`backend/src/*`, `frontend/src/*`, `prisma/schema.prisma`) і на продуктові цілі з `docs/FUNCTIONAL-SPEC.md`.

## Головні рішення одним списком

1. **Модульний моноліт зараз, мікросервіси пізніше.** Один NestJS-процес, але модулі спілкуються лише через
   публічні контракти (`contracts/`) і події. Тоді будь-який модуль можна винести в сервіс без переписування
   бізнес-логіки. → [01-system-overview.md](./01-system-overview.md)
2. **Bounded contexts замість технічних модулів.** 11 контекстів, у кожного свої таблиці. Чужу таблицю читати
   заборонено. → [02-bounded-contexts.md](./02-bounded-contexts.md)
3. **Синхронно — тільки запити через фасади, все інше — події.** Transactional outbox у PostgreSQL + BullMQ
   (Redis) як транспорт усередині моноліту; RabbitMQ — коли з'являться Python/.NET-сервіси.
   → [03-module-interaction.md](./03-module-interaction.md)
4. **Структура коду й автоматична перевірка меж** (dependency-cruiser у CI).
   → [04-backend-structure.md](./04-backend-structure.md)
5. **REST — основний API, GraphQL — тільки для Assessment (тести й теми), WebSocket — для чату.**
   → [05-api-layer.md](./05-api-layer.md)
6. **Next.js: один патерн даних** — `queryOptions` + prefetch на сервері + `HydrationBoundary`.
   → [06-frontend.md](./06-frontend.md)
7. **High-load:** stateless API + горизонтальне масштабування, PgBouncer, read replica, Redis-кеш,
   черги для всього повільного, CDN, спостережуваність (OpenTelemetry). → [07-high-load.md](./07-high-load.md)
8. **Дорожня карта до мікросервісів** з критеріями виносу. → [08-microservices-roadmap.md](./08-microservices-roadmap.md)
9. **Бібліотеки, які ставимо і навіщо.** → [09-libraries.md](./09-libraries.md)

## Загальна картина (ціль на 12 місяців)

```mermaid
flowchart TB
    subgraph Clients
        WEB["Next.js 15<br/>Learning platform<br/>SSR + TanStack Query"]
        ADMIN["Angular<br/>Admin panel (пізніше)"]
    end

    CDN["CDN (CloudFront)<br/>статика, зображення"]
    LB["Load Balancer / Ingress"]

    WEB --> CDN
    WEB -->|BFF proxy| LB
    ADMIN --> LB

    subgraph Core["NestJS — модульний моноліт (N реплік)"]
        direction TB
        API["REST · GraphQL (Assessment) · WebSocket (Chat)"]
        MODS["Bounded contexts<br/>Identity · Organization & Teams · Content<br/>Study & Progress · Assessment · Courses<br/>Classroom · Booking · Communication · Media"]
        OUTBOX[(Outbox relay)]
        API --> MODS
        MODS --> OUTBOX
    end

    LB --> API

    subgraph Workers["Worker-процеси (той самий код, інший entrypoint)"]
        W1[Notifications worker]
        W2[Import/Export worker]
        W3[Analytics worker]
    end

    subgraph External["Окремі сервіси (Фаза 3+)"]
        AI["AI Service<br/>Python / FastAPI"]
        SCH["Scheduling Service<br/>ASP.NET Core"]
    end

    PG[("PostgreSQL<br/>primary + read replica<br/>через PgBouncer")]
    REDIS[("Redis<br/>кеш, BullMQ, rate limit,<br/>socket.io adapter, лідерборди")]
    S3[("S3 / MinIO")]
    MQ{{"RabbitMQ<br/>(коли є Python/.NET)"}}

    MODS --> PG
    MODS --> REDIS
    MODS --> S3
    OUTBOX --> REDIS
    REDIS --> Workers
    OUTBOX -.-> MQ
    MQ -.-> AI
    MQ -.-> SCH
    AI -.-> MQ
    SCH -.-> MQ
```

## Як читати

| Документ | Для чого |
|---|---|
| [01-system-overview.md](./01-system-overview.md) | C4: контекст і контейнери, як розгортається |
| [02-bounded-contexts.md](./02-bounded-contexts.md) | Які модулі, що їм належить, хто від кого залежить |
| [03-module-interaction.md](./03-module-interaction.md) | Фасади, події, outbox, каталог подій, сценарії |
| [04-backend-structure.md](./04-backend-structure.md) | Папки, shared kernel, DI, правила лінту, міграція з поточної структури |
| [05-api-layer.md](./05-api-layer.md) | REST vs GraphQL vs WebSocket, BFF, версіонування |
| [06-frontend.md](./06-frontend.md) | SSR + TanStack Query, кеш, інвалідація |
| [07-high-load.md](./07-high-load.md) | Масштабування, кеш, БД, черги, спостережуваність, навантажувальні тести |
| [08-microservices-roadmap.md](./08-microservices-roadmap.md) | Фази, критерії виносу, брокер повідомлень |
| [09-libraries.md](./09-libraries.md) | Бібліотеки з поясненням |

Нові ADR: [0010](../adr/0010-modular-monolith-boundaries.md), [0011](../adr/0011-integration-events-outbox.md),
[0012](../adr/0012-messaging-transport.md), [0013](../adr/0013-graphql-scope.md).
