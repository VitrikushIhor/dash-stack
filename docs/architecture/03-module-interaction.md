# 03. Взаємодія модулів

Три способи і тільки три:

| Спосіб | Коли | Приклад | Після виносу в сервіс |
|---|---|---|---|
| **Query через фасад** (синхронно) | Потрібна відповідь зараз, лише читання | Classroom питає Organization «чи цей user член org?» | HTTP/gRPC-клієнт з тим самим інтерфейсом |
| **Integration event** (асинхронно) | Щось сталося, іншим може бути цікаво | `content.deck.forked` → Study, Analytics | Той самий event через RabbitMQ |
| **Command через чергу** (асинхронно) | Довга або ненадійна робота | «Згенеруй 20 карток» → AI | Повідомлення в черзі AI-сервісу |

Заборонено: викликати чужий use case, що **змінює** дані, імпортувати чужий репозиторій, сутність чи Prisma-модель.

## 3.1 Фасади (contracts)

Кожен модуль має папку `contracts/` — це його **єдиний** публічний API. Все інше всередині модуля приватне.

```ts
// backend/src/modules/organization/contracts/organization-access.facade.ts
import type { OrgId, OrgRole, UserId } from '@shared-kernel';

export const ORGANIZATION_ACCESS = Symbol('ORGANIZATION_ACCESS');

export interface OrganizationAccessFacade {
  getMembership(userId: UserId, orgId: OrgId): Promise<{ role: OrgRole } | null>;
  assertRole(userId: UserId, orgId: OrgId, minRole: OrgRole): Promise<void>;
  listMemberIds(orgId: OrgId): Promise<UserId[]>;
}
```

```ts
// backend/src/modules/organization/organization.module.ts
@Module({
  providers: [
    PrismaOrganizationRepository,
    OrganizationAccessService, // реалізація фасаду, тонка обгортка над use cases
    { provide: ORGANIZATION_ACCESS, useExisting: OrganizationAccessService },
  ],
  exports: [ORGANIZATION_ACCESS], // експортуємо ТІЛЬКИ токени фасадів
})
export class OrganizationModule {}
```

```ts
// backend/src/modules/classroom/application/services/task-assignee-validator.service.ts
@Injectable()
export class TaskAssigneeValidator {
  constructor(
    @Inject(ORGANIZATION_ACCESS) private readonly orgAccess: OrganizationAccessFacade,
  ) {}

  async validate(orgId: OrgId, assigneeIds: UserId[]): Promise<void> {
    const members = new Set(await this.orgAccess.listMemberIds(orgId));
    const outsiders = assigneeIds.filter((id) => !members.has(id));
    if (outsiders.length) throw new InvalidTaskAssigneesException(outsiders);
  }
}
```

Правила для фасадів:

- Повертають **read-моделі (plain objects)**, ніколи доменні сутності чи Prisma-типи.
- Токени — `Symbol`, а не рядки (`'UserRepositoryPort'`) — це прибирає колізії й дає тип.
- Методи «пакетні» там, де викликач працює зі списками (`listMemberIds`, `getDecksByIds`) — інакше N+1.
- Фасад не робить побічних ефектів. Якщо потрібно змінити чужі дані — це подія або команда.

## 3.2 Integration events

**Доменні події** (всередині модуля) і **integration events** (між модулями) — різні речі. Integration event —
це публічний, версіонований контракт, що лежить у `contracts/events/`.

```ts
// backend/src/modules/content/contracts/events/deck-forked.event.ts
import { defineIntegrationEvent } from '@platform/events';

export const DeckForked = defineIntegrationEvent('content.deck.forked', 1)<{
  deckId: string;
  sourceDeckId: string;
  ownerUserId: string;
  cardCount: number;
}>();
```

Споживач підписується декларативно:

```ts
// backend/src/modules/study/application/handlers/on-deck-forked.handler.ts
@IntegrationEventHandler(DeckForked, { consumer: 'study.init-progress' })
export class OnDeckForkedHandler {
  constructor(private readonly initProgress: InitDeckProgressUseCase) {}

  async handle(event: EventEnvelope<typeof DeckForked>): Promise<void> {
    await this.initProgress.execute({ deckId: event.payload.deckId, userId: event.payload.ownerUserId });
  }
}
```

### Конверт події

```json
{
  "id": "01JF8Z6Q3W6K8M9V4T2B7C5N1R",
  "type": "content.deck.forked",
  "version": 1,
  "occurredAt": "2026-12-14T19:40:00.000Z",
  "producer": "content",
  "correlationId": "req_7f3c…",
  "causationId": "01JF8Z6Q…",
  "actor": { "userId": "ck…", "orgId": null },
  "payload": { "deckId": "…", "sourceDeckId": "…", "ownerUserId": "…", "cardCount": 42 }
}
```

- `id` — ULID/UUIDv7: сортується за часом і служить ключем ідемпотентності.
- `version` — при несумісній зміні payload публікуємо `v2` поряд із `v1`, поки споживачі не перейдуть.
- `correlationId` береться з HTTP-запиту (`createHttpRequestId` у pino) — одна нитка в логах і трейсах.

## 3.3 Transactional outbox

Проблема «записав у БД, але не відправив подію» (dual write) вирішується так: подія пишеться **в ту саму
транзакцію**, що й бізнес-дані, а окремий процес доставляє її далі.

```mermaid
sequenceDiagram
    autonumber
    participant C as DeckController
    participant UC as ForkDeckUseCase
    participant DB as PostgreSQL
    participant R as Outbox relay
    participant Q as BullMQ (Redis)
    participant H as Study handler

    C->>UC: execute(cmd)
    UC->>DB: BEGIN
    UC->>DB: INSERT decks, flashcards
    UC->>DB: INSERT outbox_events(type='content.deck.forked')
    UC->>DB: COMMIT
    UC-->>C: 201 Created
    loop кожні 200 мс або LISTEN/NOTIFY
        R->>DB: SELECT … FOR UPDATE SKIP LOCKED LIMIT 100
        R->>Q: add job на кожного підписника
        R->>DB: UPDATE outbox_events SET published_at = now()
    end
    Q->>H: job(event)
    H->>DB: INSERT inbox_events(event_id, consumer) ON CONFLICT DO NOTHING
    alt новий запис
        H->>DB: бізнес-логіка споживача
    else дублікат
        H-->>Q: ack без дій
    end
```

```sql
-- міграція platform
CREATE TABLE outbox_events (
  id            uuid PRIMARY KEY,
  type          text        NOT NULL,
  version       int         NOT NULL,
  payload       jsonb       NOT NULL,
  headers       jsonb       NOT NULL DEFAULT '{}',
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz,
  attempts      int         NOT NULL DEFAULT 0
);
CREATE INDEX outbox_unpublished_idx ON outbox_events (occurred_at) WHERE published_at IS NULL;

CREATE TABLE inbox_events (
  event_id     uuid NOT NULL,
  consumer     text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, consumer)
);
```

Як use case кладе подію в outbox у тій самій транзакції (Prisma interactive transaction):

```ts
// backend/src/modules/content/application/use-cases/fork-deck.use-case.ts
async execute(cmd: ForkDeckCommand): Promise<DeckReadModel> {
  return this.uow.run(async (tx) => {
    const fork = await this.decks.fork(cmd.sourceDeckId, cmd.userId, tx);
    await this.outbox.add(
      DeckForked.create(
        { deckId: fork.id, sourceDeckId: cmd.sourceDeckId, ownerUserId: cmd.userId, cardCount: fork.cardCount },
        { actor: { userId: cmd.userId } },
      ),
      tx,
    );
    return fork;
  });
}
```

`UnitOfWork` і `OutboxWriter` — порти в `platform`, реалізація через Prisma `$transaction`. Альтернатива
ручному проброшуванню `tx` — `nestjs-cls` + `@nestjs-cls/transactional` (адаптер для Prisma), тоді репозиторії
автоматично беруть поточну транзакцію.

Гарантія доставки — **at-least-once**, тому кожен споживач ідемпотентний (таблиця `inbox_events` або природний
ключ на кшталт `@@unique([userId, deckId, flashcardId])`, який уже є у `VocabProgress`).

Готові npm-пакети для outbox поки сирі, тому рекомендовано **власна реалізація** (~200 рядків у `platform/outbox`):
вона прозора, тестується інтеграційними тестами на реальному Postgres (інфраструктура `common/testing/isolated-postgres.ts`
уже є).

## 3.4 Каталог подій (перша версія)

| Подія | Продюсер | Споживачі | Навіщо |
|---|---|---|---|
| `identity.user.registered` | Identity | Communication | Вітальний лист |
| `identity.user.deleted` | Identity | Content, Study, Organization, Communication | Очистка / анонімізація даних |
| `organization.member.joined` | Organization | Communication, Classroom | Сповіщення, доступ до групових завдань |
| `organization.member.removed` | Organization | Content, Classroom, Communication | Відкликати доступ до командних матеріалів |
| `content.deck.published` | Content | Study, Search indexer, Communication | Індексація каталогу, сповіщення підписників |
| `content.deck.forked` | Content | Study, Analytics | Ініціалізація прогресу, лічильник форків |
| `study.session.completed` | Study | Classroom, Analytics | Позначити призначення виконаним, статистика |
| `assessment.attempt.submitted` | Assessment | Classroom, AI, Analytics | Оцінка, AI-перевірка відкритих відповідей |
| `assessment.attempt.graded` | Assessment / AI | Classroom, Communication | Сповістити студента |
| `classroom.assignment.created` | Classroom | Communication | Сповіщення студентам |
| `booking.created` | Booking | Meeting worker, Communication, Analytics | Створити Meet/Teams, листи |
| `booking.meeting.created` | Booking (Meet worker) | Communication | Надіслати посилання на зустріч |
| `booking.cancelled` | Booking | Meeting worker, Communication | Видалити зустріч, сповістити |
| `ai.generation.requested` | Content / Assessment | AI | Згенерувати сет або тест (це команда) |
| `ai.generation.completed` | AI | Content / Assessment, Communication | Зберегти чернетку, сповістити автора |
| `chat.message.sent` | Communication | Notification worker | Push/email, якщо отримувач офлайн |

## 3.5 Ключові сценарії

### Бронювання уроку з Google Meet / Teams

```mermaid
sequenceDiagram
    autonumber
    actor S as Студент
    participant API as Booking API
    participant DB as PostgreSQL
    participant R as Outbox relay
    participant MW as Meeting worker
    participant G as Google Calendar / MS Graph
    participant N as Notification worker

    S->>API: POST /bookings {teacherId, slot}
    API->>DB: перевірка слоту (EXCLUDE constraint на tstzrange)
    API->>DB: INSERT booking(status=PENDING_MEETING) + outbox booking.created
    API-->>S: 201 {bookingId, status: PENDING_MEETING}
    R->>MW: booking.created
    MW->>G: створити подію з conferenceData / onlineMeeting
    G-->>MW: joinUrl
    MW->>DB: UPDATE booking SET meetingUrl, status=CONFIRMED + outbox booking.meeting.created
    R->>N: booking.meeting.created
    N-->>S: email + in-app з посиланням
```

- Подвійне бронювання блокує сама БД: `EXCLUDE USING gist (teacher_id WITH =, slot WITH &&)` — це надійніше
  за перевірку в коді при паралельних запитах.
- Виклик Google/Microsoft — тільки у worker з retry і backoff, ніколи не в HTTP-запиті.

### AI-генерація сету

```mermaid
sequenceDiagram
    autonumber
    actor T as Викладач
    participant API as Content API
    participant DB as PostgreSQL
    participant Q as Черга ai.generate
    participant AI as AI worker / AI Service
    participant WS as Realtime (WebSocket)

    T->>API: POST /decks/generate {topic, level: B1, count: 30}
    API->>DB: INSERT generation_job(QUEUED) + outbox ai.generation.requested
    API-->>T: 202 {jobId}
    Q->>AI: job
    AI->>AI: prompt + structured output (JSON schema)
    AI->>DB: зберегти результат, outbox ai.generation.completed
    DB-->>API: Content handler створює чернетку колоди (DRAFT)
    API->>WS: emit job.completed {deckId}
    WS-->>T: тост «Сет готовий» → перехід до редактора
```

Генерація завжди створює **чернетку** — викладач перевіряє і публікує сам.

### Здача тесту

```mermaid
sequenceDiagram
    autonumber
    actor S as Студент
    participant GQL as Assessment GraphQL
    participant DB as PostgreSQL
    participant AI as AI worker
    participant CL as Classroom handler

    S->>GQL: mutation submitAttempt(attemptId, answers)
    GQL->>DB: автоперевірка MCQ / gap-fill, INSERT answers
    GQL->>DB: outbox assessment.attempt.submitted
    GQL-->>S: {score: partial, pendingManual: 2}
    DB-->>AI: є відкриті відповіді → AI-оцінка з рубрикою
    AI->>DB: outbox assessment.attempt.graded
    DB-->>CL: позначити призначення виконаним
```
