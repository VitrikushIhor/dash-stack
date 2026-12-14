# 05. API-шар: REST, GraphQL, WebSocket

## 5.1 Що де використовуємо

| Протокол | Для чого | Чому |
|---|---|---|
| **REST** (`/api/v1/...`) | Усі команди (створити, змінити, видалити), Identity, Organization, Content, Study, Classroom, Booking, Media | Вже є, кешується HTTP/CDN, Swagger, прості rate limits, ідемпотентність через заголовок |
| **GraphQL** (`/graphql`) | Лише **Assessment** (теми, тести, секції, питання, спроби) і пізніше Courses | Глибоко вкладені дерева, різні екрани беруть різні поля (конструктор тестів, проходження, звіт викладача) |
| **WebSocket** (socket.io) | Чат, присутність, статуси фонових джобів (AI-генерація, імпорт) | Двосторонній realtime |
| **SSE** | Потоковий вивід AI (текст «друкується») | Простіше за WS, працює через BFF-проксі |

GraphQL **не** замінює REST і не стає «другим входом» в ті самі модулі. Причини і межі — в
[ADR-0013](../adr/0013-graphql-scope.md).

## 5.2 Шлях запиту

```mermaid
flowchart LR
    B["Браузер"] -->|"/api/proxy/* (cookie)"| BFF["Next.js route handler<br/>app/api/proxy/[...path]"]
    RSC["Server Component"] -->|"serverApi + Bearer"| API
    BFF -->|"Bearer access token"| API["NestJS api"]
    B -->|"wss /socket.io"| RT["NestJS realtime"]
    API --> GUARDS["Глобальні guards:<br/>CSRF → JWT → TenantRole → Throttler"]
    GUARDS --> CTRL["Controller / Resolver"]
    CTRL --> UC["Use case"]
```

BFF уже є (`frontend/src/app/api/proxy/[...path]/route.ts`): браузер не бачить токенів, тільки httpOnly cookie.
Його лишаємо — пізніше він природно стає «BFF для web» поряд з API Gateway для Angular-адмінки.

## 5.3 REST-конвенції

- Версія в шляху: `/api/v1`. Ламаюча зміна → `/api/v2` для конкретного ресурсу, старий живе 2 релізи.
- Пагінація: курсорна (`?cursor=…&limit=…`) для стрічок і великих списків (каталог, повідомлення, спроби);
  offset (`page`, `perPage`, як зараз у `common/pagination`) лише для адмінських таблиць.
- Ідемпотентність: заголовок `Idempotency-Key` на POST, що створюють ресурси або платіжні/бронювальні дії.
  У Content вже є схожий механізм (`VocabImportReceipt`, `DeckEditorReceipt`) — узагальнити в `platform/http`.
- Помилки: RFC 9457 `application/problem+json` (`type`, `title`, `status`, `detail`, `code`, `traceId`).
- Контракти для фронтенду: генерувати типи з OpenAPI (`openapi-typescript`) замість ручних типів у
  `entities/*/model/types.ts` — розбіжності ловить `tsc`.

## 5.4 GraphQL для Assessment

```graphql
type Test {
  id: ID!
  title: String!
  level: CefrLevel
  topic: Topic
  sections: [TestSection!]!
  questionCount: Int!
  myLastAttempt: TestAttempt
}

type TestSection {
  id: ID!
  title: String
  questions: [Question!]!
}

union Question = MultipleChoiceQuestion | GapFillQuestion | OpenAnswerQuestion

type Mutation {
  startAttempt(testId: ID!): TestAttempt!
  saveAnswer(attemptId: ID!, questionId: ID!, answer: AnswerInput!): SaveAnswerPayload!
  submitAttempt(attemptId: ID!): SubmitAttemptPayload!
}
```

Обов'язкові захисти:

- **DataLoader** на кожне поле-зв'язок (`sections`, `questions`, `topic`) — інакше N+1.
- **Ліміт глибини й складності** запиту (`graphql-depth-limit`, оцінка складності), вимкнена introspection у проді.
- **Persisted queries** (APQ): клієнт шле хеш, а не повний текст — менше трафіку і можна дозволити лише відомі запити.
- Авторизація — у use case, не в резолвері: резолвер лише викликає ті самі use cases, що й REST.
- Правильні відповіді на питання **ніколи** не віддаються студенту до сабміту — окремі read-моделі для
  «автора тесту» і «студента».

Code-first (`@nestjs/graphql` + `@nestjs/apollo` або `@nestjs/mercurius`). Mercurius швидший на Fastify, але
проєкт на Express (`@nestjs/platform-express`), тому за замовчуванням — **Apollo**.

## 5.5 Realtime (чат)

- `@nestjs/websockets` + `@nestjs/platform-socket.io`, окремий entrypoint `realtime.ts`.
- `@socket.io/redis-adapter` — події між репліками realtime через Redis.
- Аутентифікація на handshake тим самим access token (cookie через BFF-домен або короткоживучий WS-ticket,
  виданий REST-ендпоінтом).
- Кімнати: `user:{id}`, `conversation:{id}`, `org:{id}`.
- Повідомлення спершу пишуться в PostgreSQL (джерело правди), потім розсилаються. Історія — REST з курсорною
  пагінацією.
- Sticky sessions на ingress лише для fallback-транспорту long-polling; з WebSocket-only не потрібні.
