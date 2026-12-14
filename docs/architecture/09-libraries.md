# 09. Бібліотеки

Перед встановленням перевіряти актуальну версію і сумісність з NestJS 11 / Next.js 15 / Prisma 7.
Позначки: **Ф0–Ф6** — фаза з [08-microservices-roadmap.md](./08-microservices-roadmap.md).

## Бекенд (NestJS)

| Потреба | Бібліотека | Фаза | Навіщо / нотатки |
|---|---|---|---|
| Межі модулів | `dependency-cruiser` (dev) | Ф0 | Правила імпортів у CI, граф залежностей |
| Контекст запиту, транзакції | `nestjs-cls`, `@nestjs-cls/transactional`, `@nestjs-cls/transactional-adapter-prisma` | Ф1 | `correlationId`, поточний user, транзакція без проброшування `tx` |
| Redis-клієнт | `ioredis` | Ф1 | Кеш, локи, sorted sets; потрібен BullMQ |
| Черги | `bullmq`, `@nestjs/bullmq` | Ф1 | Фонові задачі, repeatable jobs, доставка подій |
| UI для черг | `@bull-board/api`, `@bull-board/nestjs` | Ф1 | Моніторинг черг (лише за адмін-доступом) |
| Кеш | `@nestjs/cache-manager`, `cache-manager`, `@keyv/redis` | Ф1 | Або тонкий власний `CacheService` над `ioredis` — простіше з тегами |
| Rate limit у Redis | `@nest-lab/throttler-storage-redis` | Ф1 | Спільні лічильники для всіх реплік |
| ID подій | `uuid` (v7) або `ulid` | Ф1 | Сортовані за часом ідентифікатори |
| Read replica | `@prisma/extension-read-replicas` | Ф1 | `prisma.$replica()` для каталогу/пошуку |
| Трейси | `@opentelemetry/sdk-node`, `@opentelemetry/auto-instrumentations-node`, `@prisma/instrumentation` | Ф1 | HTTP, Express, Prisma, ioredis, BullMQ |
| Метрики | `prom-client` (або `@willsoto/nestjs-prometheus`) | Ф1 | `/metrics` для Prometheus |
| Помилки | `@sentry/nestjs` | Ф1 | Агрегація винятків |
| Circuit breaker | `opossum` | Ф1 | Unsplash, Google, Microsoft, LLM |
| Валідація конфігу | `zod` | Ф0 | Одна схема на весь env (на фронті вже Zod) |
| GraphQL | `@nestjs/graphql`, `@nestjs/apollo`, `@apollo/server`, `graphql` | Ф2 | Code-first, лише Assessment |
| DataLoader | `dataloader` | Ф2 | Проти N+1 у резолверах |
| Захист GraphQL | `graphql-depth-limit`, `graphql-query-complexity` | Ф2 | Ліміти глибини й складності |
| WebSocket | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` | Ф2 | Чат, статуси джобів |
| Масштабування WS | `@socket.io/redis-adapter` | Ф2 | Події між репліками realtime |
| Google | `googleapis` | Ф2 | Calendar API з `conferenceData` для Meet, OAuth-токени |
| Microsoft | `@microsoft/microsoft-graph-client`, `@azure/msal-node` | Ф2 | Teams `onlineMeetings`, календар |
| Часові зони | `date-fns-tz` (поряд з `date-fns`, що вже є) | Ф2 | Слоти бронювання в TZ викладача |
| RabbitMQ | `amqplib` або `@golevelup/nestjs-rabbitmq` | Ф3 | Шина між сервісами |
| Контракти подій | `json-schema-to-typescript` (dev) | Ф3 | Типи з JSON Schema |
| OpenAPI → типи | `openapi-typescript` (у фронтенді, dev) | Ф0 | Типи API для фронтенду з Swagger |

Не потрібні: `@nestjs/cqrs` (use cases вже є), `@nestjs/microservices` як основа (працюємо через власну
абстракцію подій; можна взяти його RMQ-транспорт пізніше, якщо зручно), Kafka-клієнти до появи реальної потреби.

## Фронтенд (Next.js)

| Потреба | Бібліотека | Навіщо |
|---|---|---|
| ESLint для Query | `@tanstack/eslint-plugin-query` | Стабільний QueryClient, повні ключі |
| Realtime | `socket.io-client` | Чат, статуси AI-джобів |
| GraphQL-клієнт | `graphql-request` + `@graphql-codegen/cli` (client preset) | Типізовані запити Assessment, без Apollo Client — кешем лишається TanStack Query |
| Помилки | `@sentry/nextjs` | Помилки й performance на клієнті |
| Трейси | `@vercel/otel` або `@opentelemetry/sdk-node` | Наскрізний trace від Next до Nest |
| Типи API | `openapi-typescript` | Генерація з Swagger бекенду |

## Інфраструктура

| Компонент | Що | Де |
|---|---|---|
| Redis 7 | Кеш, BullMQ, rate limit, WS adapter | `docker-compose.dev.yml` → ElastiCache / Upstash у проді |
| PgBouncer | Пулінг з'єднань | Перед PostgreSQL |
| MinIO | S3 локально | `docker-compose.dev.yml` |
| RabbitMQ 3.13+/4 | Шина (Фаза 3) | compose → Amazon MQ / CloudAMQP |
| Prometheus + Grafana + Loki + Tempo | Спостережуваність | Grafana Cloud або self-hosted |
| k6 | Навантажувальні тести | `perf/` у репозиторії |
| Meilisearch | Пошук (коли FTS не вистачить) | Окремий контейнер |

## AI-сервіс (Python, Фаза 3)

| Потреба | Бібліотека |
|---|---|
| HTTP API | `fastapi`, `uvicorn` |
| Моделі даних | `pydantic` v2 |
| LLM | SDK провайдера (`anthropic` тощо) зі structured output / tool use |
| Черги | `aio-pika` (RabbitMQ) |
| БД | `sqlalchemy` 2 + `asyncpg`, `pgvector` для ембеддингів |
| Спостережуваність | `opentelemetry-instrumentation-fastapi` |

## Scheduling-сервіс (.NET, Фаза 4)

| Потреба | Бібліотека |
|---|---|
| API | ASP.NET Core Minimal APIs |
| БД | EF Core + Npgsql |
| Шина | MassTransit (RabbitMQ transport, вбудований outbox) |
| Microsoft | Microsoft.Graph SDK |
| Google | Google.Apis.Calendar.v3 |
| Фонові задачі | Hangfire або Quartz.NET |
