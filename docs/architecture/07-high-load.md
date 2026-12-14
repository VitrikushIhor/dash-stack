# 07. Як зробити систему високонавантаженою

High-load — це не «поставити Kafka», а прибрати вузькі місця по черзі, вимірюючи кожен крок. Порядок нижче
відповідає тому, де навчальна платформа впирається першою.

## 7.1 Профіль навантаження

| Потік | Характер | Частка запитів (оцінка) | Що важливо |
|---|---|---|---|
| Каталог, сторінки колод | Читання, публічне, однакове для всіх | 40% | Кеш, CDN, read replica |
| Навчання (Learn, Flashcards, Match) | Багато дрібних записів прогресу від одного користувача | 35% | Швидкі записи, батчинг, індекси |
| Тести | Пікові хвилі (вся група стартує в 10:00) | 10% | Черги для оцінювання, ліміти |
| Чат, сповіщення | Довгі з'єднання | 10% | Realtime-процес окремо, Redis adapter |
| AI, імпорт, листи | Повільно, дорого | 5% | Тільки черги, ніколи в HTTP |

## 7.2 Цільові показники (SLO)

| Метрика | Ціль |
|---|---|
| p95 читання (каталог, колода) | < 150 мс на API, < 800 мс TTFB сторінки |
| p95 запису прогресу | < 100 мс |
| Доступність API | 99.9% на місяць |
| Затримка доставки подій (outbox → споживач) | p95 < 2 с |
| Помилки 5xx | < 0.1% |

## 7.3 Архітектура під навантаженням

```mermaid
flowchart TB
    U["Користувачі"] --> CDN["CDN<br/>статика Next, зображення S3,<br/>кешовані публічні сторінки"]
    CDN --> LB["Load Balancer"]
    LB --> FE["Next.js ×N<br/>ISR / revalidateTag"]
    FE --> API["NestJS api ×N<br/>stateless"]
    LB --> RT["realtime ×N"]

    API --> L1["L1: in-memory LRU<br/>(конфіг, довідники)"]
    API --> L2[("L2: Redis<br/>cache-aside, теги")]
    API --> PGB["PgBouncer<br/>transaction pooling"]
    PGB --> PRIMARY[("PG primary<br/>записи")]
    PGB --> REPLICA[("PG replica<br/>каталог, пошук, звіти")]
    PRIMARY -. стрімінгова реплікація .-> REPLICA

    API --> Q[("Redis / BullMQ")]
    Q --> WK["workers ×N"]
    WK --> PGB
    RT --> L2
```

## 7.4 Кроки, від найдешевшого до найдорожчого

### 1. Stateless API і горизонтальне масштабування

- Сесії вже в PostgreSQL (`AuthSession`), файли в S3 — API майже stateless. Прибрати решту стану в пам'яті:
  `ThrottlerModule.forRoot` у `vocab.module.ts` (лічильники в пам'яті процесу) → спільне сховище в Redis.
- `ServeStaticModule` для `/uploads/images` працює тільки з локальним диском — у проді лише S3 + CloudFront.
- Graceful shutdown (вже є `enableShutdownHooks`) + readiness probe (`@nestjs/terminus` вже є), щоб rolling
  update не рвав запити.

### 2. PostgreSQL

- **PgBouncer** у transaction mode перед БД: 10 реплік API × пул 10 = 100 з'єднань, а Postgres оптимально
  тримає значно менше активних. Пул у `databasePoolConfig` зменшити до 5–10 на процес.
- **Read replica** для читань, яким не страшна затримка в 100–500 мс: каталог, пошук, лідерборди, звіти.
  Prisma: `@prisma/extension-read-replicas` — `prisma.$replica().deck.findMany(...)` явно в read-репозиторіях.
  Запити «прочитай те, що щойно записав» — тільки primary.
- **Індекси під реальні запити.** Додати `pg_stat_statements`, раз на спринт переглядати топ-20 за `total_time`.
  Для каталогу — `pg_trgm` GIN-індекс на `title`, `tags` (GIN), повнотекстовий `tsvector`.
- **Партиціювання** таблиць, що ростуть найшвидше: `vocab_study_attempts`, `match_session_attempts`,
  майбутні `attempt_answers`, `messages`, `outbox_events` — по місяцях (`PARTITION BY RANGE (created_at)`),
  старі партиції — в архів/видалення. Робити, коли таблиця перевищить ~50 млн рядків, не раніше.
- **Ніяких `count(*)` на великих таблицях у гарячих шляхах.** Лічильники (кількість карток, форків) —
  денормалізовані колонки, які оновлюються подіями.

### 3. Кешування

| Що | Де | TTL | Інвалідація |
|---|---|---|---|
| Публічні сторінки каталогу | CDN + Next ISR | 60 с | `revalidateTag('catalog')` за подією `content.deck.published` |
| Метадані колоди (`GetDeckMetadata`) | Redis | 10 хв | Подія `content.deck.updated` → `DEL deck:{id}:*` |
| Членство/роль в організації | Redis | 60 с | `organization.member.*` |
| Поточний користувач (`/me`) | Redis | 30 с | `identity.user.updated` |
| Лідерборд Match | Redis sorted set (`ZADD`/`ZREVRANGE`) | постійно | Запис результату; знімок у PG раз на 5 хв |

Патерн — **cache-aside** з версіонованими ключами (`deck:v3:{id}`), захист від cache stampede — блокування
на перебудову (`SET NX` lock) або `stale-while-revalidate`. Все через `platform/cache`, модулі не працюють з Redis напряму.

### 4. Черги і фонові процеси (BullMQ)

Все, що довше ~200 мс або залежить від зовнішнього сервісу, — у чергу:

| Черга | Задачі | Паралелізм | Retry |
|---|---|---|---|
| `notifications` | email, push, in-app | 20 | 5, exponential |
| `import-export` | імпорт CSV/Quizlet, експорт | 4 | 3 |
| `media` | resize зображень (`sharp`), видалення сиріт | 4 | 3 |
| `ai` | генерація сетів/тестів, AI-оцінювання | 2–5 (ліміт провайдера) | 3 + rate limiter черги |
| `meetings` | створення/скасування Meet/Teams | 5 | 5 |
| `maintenance` | `cleanup-pending-files`, `cleanup-expired-credentials` як repeatable jobs | 1 | — |
| `events.*` | доставка integration events від outbox relay | 10 | 10 + dead-letter |

Задачі ідемпотентні (`jobId` = `eventId`), невдалі після всіх спроб — у DLQ з алертом.

### 5. Запис прогресу навчання

- Клієнт уже синхронізує прогрес пакетами (`use-flashcard-progress-sync`, `use-adaptive-progress-sync`) — лишити
  батчинг (≤ 1 запит на 2–5 с або на 20 відповідей) і `Idempotency-Key`.
- Сервер: один `INSERT … ON CONFLICT (user_id, deck_id, flashcard_id) DO UPDATE` на пакет (`unnest` масивів),
  а не цикл з окремими запитами.
- Агрегати (streak, денна статистика) рахує Analytics worker за подією `study.session.completed`, не HTTP-запит.

### 6. Пошук

- Етап 1: PostgreSQL FTS + `pg_trgm` на репліці — вистачить на сотні тисяч колод.
- Етап 2: Meilisearch (простий, швидкий typo-tolerant пошук) або OpenSearch, індексація за подіями
  `content.deck.published/unpublished/updated`. БД лишається джерелом правди.

### 7. Rate limiting і захист

- Один throttler storage у Redis для всіх модулів (ADR-0004 описує PG-лічильники для auth — їх можна лишити,
  але vocab/assessment/ai переходять на Redis).
- Окремі квоти на дорогі дії: AI-генерація (N на день на користувача/організацію), імпорт, створення зустрічей.
- Ліміт розміру GraphQL-запиту, глибини і складності.

### 8. Зовнішні інтеграції

- Таймаут на кожен виклик (Unsplash, Google, Microsoft, LLM), retry з jitter, **circuit breaker** (`opossum`):
  якщо Unsplash лежить, пошук фото повертає порожній результат, а не 30-секундне очікування.
- Ключі доступу користувачів до Google/Microsoft — шифрування на рівні застосунку (envelope encryption, KMS).

### 9. Спостережуваність

- **Трейси**: OpenTelemetry SDK для Node (HTTP, Express, Prisma, ioredis, BullMQ) → OTLP → Tempo/Jaeger.
  `traceId` у кожному лог-рядку pino і в `problem+json` відповіді.
- **Метрики**: RED (rate, errors, duration) на кожен endpoint, довжина черг, затримка outbox, пул з'єднань
  → Prometheus + Grafana.
- **Логи**: pino (вже є) → Loki / CloudWatch, JSON, без PII (redact вже налаштований).
- **Помилки**: Sentry на фронті й бекенді.
- **Алерти** від SLO: burn rate 5xx, p95 латентність, outbox lag > 30 с, DLQ > 0.

### 10. Навантажувальне тестування

- **k6** сценарії в `perf/`: «студент вчить колоду 10 хв», «група з 200 студентів одночасно стартує тест»,
  «каталог з фільтрами», «100 одночасних чатів».
- Запуск на staging з копією обсягів даних, перед кожним великим релізом; результати — в PR.
- Ціль першого раунду: знайти межу одного pod API і одного Postgres, а не «витримати мільйон».

## 7.5 Орієнтовна ємність

| Етап | Користувачів активних одночасно | Інфраструктура |
|---|---|---|
| MVP | до 500 | 2× api, 1× worker, PG 2 vCPU, Redis 1 GB |
| Ріст | до 5 000 | 4–6× api, 2× worker, 2× realtime, PG 8 vCPU + replica, PgBouncer, Redis 4 GB |
| Масштаб | 20 000+ | HPA, винесені AI/Scheduling/Chat, партиціювання, пошуковий рушій, RabbitMQ |

Цифри — орієнтир для планування; реальні межі показують k6-тести (крок 10).
