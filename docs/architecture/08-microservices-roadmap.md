# 08. Дорожня карта до мікросервісів

## 8.1 Принцип

Мікросервіс виносимо тоді, коли є **конкретна причина**, а не «бо так модно»:

| Причина | Приклад у dash-stack |
|---|---|
| Інша мова / екосистема дає реальну перевагу | AI — Python (LLM SDK, NLP, оцінка вимови); Scheduling — .NET (Microsoft Graph SDK, Ihor хоче .NET) |
| Інший профіль навантаження | Chat — тисячі довгих з'єднань; AI — довгі, дорогі задачі |
| Інший цикл релізів / окрема команда | Адмінка на Angular |
| Окремі вимоги безпеки | Ключі доступу до календарів користувачів |

Поки причини немає — модуль живе в моноліті. Межі вже готові (02–04), тому винос — це заміна адаптерів, а не
переписування.

## 8.2 Фази

```mermaid
flowchart LR
    F0["Фаза 0<br/>Межі модулів<br/>shared-kernel, contracts,<br/>dependency-cruiser"] --> F1
    F1["Фаза 1<br/>Platform<br/>Redis, BullMQ, outbox,<br/>OpenTelemetry"] --> F2
    F2["Фаза 2<br/>Нові контексти в моноліті<br/>Assessment (GraphQL),<br/>Booking, Chat"] --> F3
    F3["Фаза 3<br/>AI Service<br/>Python / FastAPI<br/>+ RabbitMQ"] --> F4
    F4["Фаза 4<br/>Scheduling Service<br/>ASP.NET Core"] --> F5
    F5["Фаза 5<br/>Chat Service<br/>якщо realtime-навантаження<br/>заважає API"] --> F6
    F6["Фаза 6<br/>Angular Admin<br/>+ API Gateway"]
```

| Фаза | Результат | Критерій готовності |
|---|---|---|
| 0 | Модулі в `modules/`, контракти, CI перевіряє межі | `arch:check` зелений з `severity: error`, 0 прямих звернень до чужих таблиць |
| 1 | Redis у compose і проді, BullMQ, outbox + inbox, трейси | Всі email і cleanup-скрипти — через черги; outbox lag на дашборді |
| 2 | Assessment, Booking, Chat — модулі в моноліті | Сценарії з 03 працюють end-to-end, події в каталозі |
| 3 | AI-сервіс окремо | Content/Assessment спілкуються з AI лише через RabbitMQ, моноліт не знає про LLM SDK |
| 4 | Scheduling-сервіс окремо | Booking-модуль у моноліті перетворюється на тонкий фасад/клієнт або зникає |
| 5 | Chat-сервіс окремо | Лише якщо k6 показує, що WS-з'єднання погіршують p95 API |
| 6 | Адмінка | Angular → Gateway → ті самі API |

## 8.3 Ціль після Фази 6

```mermaid
flowchart TB
    subgraph Clients
        NEXT["Next.js<br/>Learning platform"]
        NG["Angular<br/>Admin panel"]
    end
    NEXT --> BFF["Next.js BFF"]
    NG --> GW["API Gateway<br/>(Traefik / Kong / Envoy)<br/>JWT, rate limit, routing"]
    BFF --> GW

    subgraph Services
        CORE["Core Service — NestJS<br/>Identity, Organization, Content,<br/>Study, Assessment, Courses, Classroom, Media"]
        CHAT["Chat Service — NestJS<br/>WebSocket"]
        AI["AI Service — Python / FastAPI"]
        SCH["Scheduling Service — ASP.NET Core"]
    end
    GW --> CORE
    GW --> CHAT
    GW --> SCH

    CORE --- CDB[("Core DB<br/>PostgreSQL")]
    CHAT --- CHDB[("Chat DB<br/>PostgreSQL")]
    AI --- AIDB[("AI DB<br/>PostgreSQL + pgvector")]
    SCH --- SDB[("Scheduling DB<br/>PostgreSQL")]

    MQ{{"RabbitMQ<br/>topic exchanges"}}
    CORE <--> MQ
    CHAT <--> MQ
    AI <--> MQ
    SCH <--> MQ

    MQ --> NW["Notification worker<br/>email / push"]
    MQ --> AW["Analytics worker<br/>learning events → ClickHouse (пізніше)"]
```

Кожен сервіс — **своя база**. Спільних таблиць немає.

## 8.4 RabbitMQ, Kafka чи Redis?

| | Redis (BullMQ) | RabbitMQ | Kafka |
|---|---|---|---|
| Що це | Черга задач поверх Redis | Брокер повідомлень, маршрутизація | Розподілений лог подій |
| Сильне | Вже потрібен для кешу; retry, delay, cron, rate limit з коробки; чудова інтеграція з Nest | Зрілі клієнти для Node, Python, .NET; topic exchange, DLX, підтвердження | Перечитування історії, величезна пропускна здатність, стрім-аналітика |
| Слабке | Тільки Node-екосистема по-справжньому; не для міжмовної шини | Немає повторного читання історії | Складна експлуатація, надмірна для цього масштабу |
| Роль у dash-stack | **Зараз:** фонові задачі і доставка подій усередині моноліту | **З Фази 3:** шина між Core, AI, Scheduling, Chat | **Можливо пізніше:** лише для аналітики навчальних подій, якщо обсяг стане великим |

Рішення: [ADR-0012](../adr/0012-messaging-transport.md). Абстракція `platform/events` ховає транспорт, тому
перехід з BullMQ на RabbitMQ — заміна адаптера relay, а не зміна модулів.

### Топологія RabbitMQ (Фаза 3+)

- Exchange `dash.events` (type `topic`), routing key = тип події (`content.deck.published`).
- Черга на кожного споживача: `ai.q` з bind `ai.generation.requested`, `notifications.q` з bind `*.*.created`, …
- Dead-letter exchange `dash.dlx` для повідомлень, що не обробились після N спроб.
- Контракти подій — JSON Schema в `contracts/events/*.schema.json`, з якої генеруються типи для TS
  (`json-schema-to-typescript`), Python (`datamodel-code-generator` → Pydantic) і C# (`NJsonSchema`).

## 8.5 Як виносити модуль (strangler)

```mermaid
sequenceDiagram
    participant M as Моноліт
    participant F as Фасад (той самий інтерфейс)
    participant S as Новий сервіс

    Note over M,F: Крок 1: модуль у моноліті, інші ходять через фасад
    M->>F: OrganizationAccess.getMembership()
    Note over F,S: Крок 2: сервіс піднятий, дані копіюються подіями (dual run)
    Note over F,S: Крок 3: фасад отримує HTTP-адаптер, feature flag перемикає трафік
    M->>F: OrganizationAccess.getMembership()
    F->>S: GET /memberships/…
    Note over M: Крок 4: код модуля і його таблиці видаляються з моноліту
```

## 8.6 Що потрібно для мікросервісів, але не раніше

- Service-to-service автентифікація (mTLS або короткоживучі JWT з JWKS від Identity).
- Розподілені трейси через межі сервісів (W3C `traceparent` у заголовках AMQP).
- Контрактні тести (Pact) між споживачами і продюсерами API.
- Окремі CI-пайплайни і версіонування на сервіс; спільні контракти — окремий пакет `packages/contracts`.
