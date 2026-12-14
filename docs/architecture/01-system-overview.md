# 01. Огляд системи (C4)

## 1.1 Системний контекст

Хто користується платформою і з якими зовнішніми системами вона говорить.

```mermaid
flowchart LR
    STUDENT(["Студент"])
    TEACHER(["Викладач / команда викладачів"])
    ADMIN(["Адміністратор платформи"])

    SYS["dash-stack<br/>платформа вивчення англійської"]

    GOOGLE["Google<br/>OAuth, Calendar, Meet"]
    MS["Microsoft<br/>Entra ID, Graph, Teams"]
    LLM["LLM-провайдер<br/>(Claude / інші)"]
    SMTP["Email-провайдер<br/>(SES / SMTP)"]
    UNSPLASH["Unsplash API"]
    S3["S3 + CloudFront"]

    STUDENT -->|вчить сети, проходить тести, бронює уроки| SYS
    TEACHER -->|створює сети й тести, веде групи, проводить зустрічі| SYS
    ADMIN -->|модерація каталогу, користувачі| SYS

    SYS --> GOOGLE
    SYS --> MS
    SYS --> LLM
    SYS --> SMTP
    SYS --> UNSPLASH
    SYS --> S3
```

## 1.2 Контейнери: зараз → ціль

| Контейнер | Зараз | Ціль |
|---|---|---|
| Web-клієнт | Next.js 15, App Router, BFF-проксі, TanStack Query | Те саме + єдиний SSR-патерн (див. 06) |
| Admin | — | Angular, через той самий API (Фаза 6) |
| API | NestJS, один процес, REST | NestJS, N реплік, REST + GraphQL (Assessment) + WebSocket (Chat) |
| Workers | Скрипти `files:cleanup:pending`, `auth:cleanup:expired` вручну/cron | Окремий entrypoint `worker.ts` з BullMQ-процесорами і repeatable jobs |
| БД | PostgreSQL 15 | PostgreSQL 16+, PgBouncer, 1 read replica |
| Кеш / черги | — (лічильники throttling у PG) | Redis 7: кеш, BullMQ, rate limit, socket.io adapter, лідерборди |
| Файли | Local / S3 + CloudFront | S3 + CloudFront, MinIO локально |
| AI | — | Python/FastAPI сервіс (Фаза 3) |
| Scheduling | — | Спершу модуль у моноліті, потім ASP.NET Core (Фаза 4) |
| Брокер | — | Outbox → BullMQ; RabbitMQ з Фази 3 |

## 1.3 Один код — кілька ролей процесу

Моноліт масштабується не «одним великим процесом», а **кількома типами процесів з одного образу**:

```mermaid
flowchart LR
    IMG["Docker image<br/>backend"]
    IMG --> P1["api<br/>node dist/main.js<br/>HTTP + GraphQL"]
    IMG --> P2["realtime<br/>node dist/realtime.js<br/>WebSocket gateway"]
    IMG --> P3["worker<br/>node dist/worker.js<br/>BullMQ processors"]
    IMG --> P4["outbox-relay<br/>node dist/relay.js<br/>1 активний екземпляр"]
    IMG --> P5["migrate<br/>prisma migrate deploy<br/>K8s Job перед релізом"]
```

Кожен entrypoint створює `NestFactory` з **підмножиною модулів** (наприклад, worker не піднімає контролери).
Це дає незалежне масштабування: API масштабуємо за RPS, worker — за довжиною черги, realtime — за кількістю
з'єднань.

## 1.4 Розгортання

```mermaid
flowchart TB
    subgraph K8s["Kubernetes / ECS"]
        ING["Ingress (NGINX / ALB)<br/>TLS, sticky для /socket.io"]
        FE["frontend ×2..N<br/>HPA за CPU"]
        API["api ×2..N<br/>HPA за CPU/RPS"]
        RT["realtime ×2..N<br/>HPA за з'єднаннями"]
        WK["worker ×1..N<br/>KEDA за довжиною черги"]
        RL["outbox-relay ×1<br/>(leader lock)"]
        PGB["PgBouncer ×2"]
    end
    ING --> FE
    ING --> API
    ING --> RT
    FE --> API
    API --> PGB
    WK --> PGB
    RL --> PGB
    PGB --> PGP[("PG primary")]
    PGB --> PGR[("PG replica")]
    API --> R[("Redis")]
    RT --> R
    WK --> R
    RL --> R
```

Локально все лишається в `docker-compose.dev.yml`: додаються сервіси `redis`, `minio`, а пізніше `rabbitmq`.
