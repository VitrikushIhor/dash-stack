# 02. Bounded contexts і межі модулів

## 2.1 Принцип

Модуль = **bounded context**: окрема бізнес-мова, свої таблиці, свій публічний контракт. Поточні модулі
(`auth`, `user`, `organization`, `invitation`, `task`, `label`, `vocab`, `storage`, `email`) перегруповуються так:

| Контекст | З чого складається зараз | Що додається | Майбутній сервіс |
|---|---|---|---|
| **Identity** | `auth` + `user` (профіль) | 2FA, видалення акаунта | лишається в Core |
| **Organization** | `organization` + `invitation` | Teams (команди викладачів), групи студентів | Core |
| **Content** | `vocab`: колоди, картки, форки, публікація, імпорт/експорт | Командні колоди, модерація каталогу | Core |
| **Study** | `vocab`: прогрес, SRS, сесії Match, лідерборд | Статистика, streaks | Core (кандидат на винос за навантаженням) |
| **Assessment** | — | Теми, банк питань, тести, спроби, оцінювання (GraphQL) | Core |
| **Courses** | — | Курси, уроки, проходження | Core |
| **Classroom** | `task` + `label` + календарна проєкція | Призначення (assignment) сетів, тестів і уроків | Core |
| **Booking** | — | Слоти доступності, бронювання, Meet/Teams | **Scheduling Service (.NET)** |
| **Communication** | `email` | Чат, in-app сповіщення, push | **Chat Service** + Notification worker |
| **AI** | — | Генерація сетів і тестів, перевірка відповідей | **AI Service (Python)** |
| **Media** | `storage` | Обробка зображень у фоні | Core |

Плюс два технічні шари, які **не є** бізнес-модулями:

- `shared-kernel` — типи, які однаково розуміють усі: `UserId`, `OrgId`, `OrgRole`, `CurrentUser`,
  `TenantContext`, базовий `DomainEvent`, `Pagination`, помилки. Без бізнес-логіки й без залежностей.
- `platform` — інфраструктура: Prisma, outbox, event bus, кеш, черги, throttling, логування, конфіг.

## 2.2 Хто чим володіє (таблиці)

Правило: **одна таблиця — один власник.** Інші контексти отримують дані лише через фасад власника або з подій.

| Контекст | Таблиці (Prisma models) |
|---|---|
| Identity | `User`, `AuthSession`, `AuthRateLimit`, `Account`, `VerificationToken` |
| Organization | `Organization`, `Membership`, `Invitation`, нові `Team`, `TeamMember`, `StudentGroup` |
| Content | `Deck`, `Flashcard`, `VocabImportReceipt`, `DeckEditorReceipt` |
| Study | `VocabProgress`, `VocabStudyAttempt`, `MatchSession`, `MatchSessionAttempt`, `MatchSessionCard`, `DeckLeaderboard` |
| Classroom | `Task`, `OrganizationLabel`, `Checklist`, `ChecklistItem`, `CalendarEvent`, `Project` * |
| Media | `StoredFile` |
| Assessment | нові `Topic`, `Question`, `QuestionOption`, `Test`, `TestSection`, `TestAttempt`, `AttemptAnswer` |
| Courses | нові `Course`, `Lesson`, `LessonBlock`, `Enrollment`, `LessonCompletion` |
| Booking | нові `AvailabilityRule`, `Booking`, `Meeting`, `CalendarConnection` |
| Communication | нові `Conversation`, `ConversationMember`, `Message`, `Notification`, `NotificationPreference` |
| AI | нові `GenerationJob`, `GenerationResult` (поки AI в моноліті) |
| platform | нові `outbox_events`, `inbox_events` |

\* `Project`, `Checklist`, `ChecklistItem`, `CalendarEvent` зараз у коді не використовуються. Рішення: або видалити
міграцією, або використати `CalendarEvent` як проєкцію для Booking. До рішення — не чіпати.

**Поточні порушення, які треба прибрати** (з аудиту):

| Де | Що читає чуже | Як виправити |
|---|---|---|
| `task/infrastructure/persistence/prisma-task.repository.ts` | `membership` (реалізує `'MembershipRepositoryPort'`) | Фасад `OrganizationAccess.listMemberIds(orgId)` |
| `invitation/infrastructure/persistence/prisma-invitation.repository.ts` | `membership`, `organization` | Invitation переїжджає всередину Organization — стає своїм |
| `organization/infrastructure/persistence/prisma-organization.repository.ts` | `storedFile` | Фасад `MediaFiles.resolve(fileId)` |
| `storage/infrastructure/persistence/prisma-stored-file.repository.ts` | `organization` | Перевірку доступу передає викликач (Organization), Media не знає про організації |

### Зовнішні ключі між контекстами

- **Нові таблиці** зберігають чужі ідентифікатори як звичайні колонки (`ownerUserId String`) **без** Prisma-relation
  на чужу модель. Цілісність гарантує подія видалення (`identity.user.deleted` → власник чистить свої дані).
- **Існуючі relation** (наприклад, `Deck.owner → User`) лишаємо, але `include`/`select` через межу контексту
  забороняємо. FK прибираємо тоді, коли контекст виносимо в сервіс.
- Схему Prisma розбити на файли за контекстами (`prisma/schema/identity.prisma`, `content.prisma`, …) — Prisma це
  підтримує, і власність видно з назви файлу. Опційно — окремі PostgreSQL schemas на контекст (`multiSchema`), що
  спростить майбутній винос бази.

## 2.3 Карта залежностей (ціль)

Стрілка `A → B` означає «A викликає фасад B». Пунктир — «A підписаний на події B». Циклів бути не повинно.

```mermaid
flowchart TB
    ID[Identity]
    ORG[Organization]
    MED[Media]
    CNT[Content]
    STD[Study]
    ASM[Assessment]
    CRS[Courses]
    CLS[Classroom]
    BKG[Booking]
    COM[Communication]
    AI[AI]

    ORG --> ID
    CNT --> ORG
    CNT --> MED
    STD --> CNT
    ASM --> ORG
    ASM --> CNT
    CRS --> CNT
    CRS --> ASM
    CRS --> ORG
    CLS --> ORG
    CLS --> MED
    BKG --> ORG
    COM --> ORG

    CNT -.->|deck.published/forked| STD
    ID -.->|user.deleted| CNT
    ID -.->|user.deleted| STD
    AI -.->|generation.completed| CNT
    AI -.->|generation.completed| ASM
    ASM -.->|attempt.submitted| CLS
    STD -.->|session.completed| CLS
    BKG -.->|booking.created| COM
    CLS -.->|assignment.created| COM
    ORG -.->|member.joined| COM
```

`shared-kernel` доступний усім і не залежить ні від кого (на схемі не показаний, щоб не захаращувати).

## 2.4 Мультитенантність і доступ

- Студент може вчитися **без організації** (особисті колоди, публічний каталог) — тому Content і Study працюють
  у межах `userId`, а не лише `orgId`.
- Командний контент: у `Deck` (і майбутніх `Test`, `Course`) додається нульове `ownerOrgId` і видимість
  `TEAM` поряд із `PRIVATE | UNLISTED | PUBLIC`. Права перевіряє фасад Organization:
  `OrganizationAccess.can(userId, orgId, 'content.edit')`.
- `TenantContext` (поточна організація з `RequireTenantRole`) переїжджає в shared-kernel, сам guard — у
  Organization, а реєструється глобально (див. 04).
