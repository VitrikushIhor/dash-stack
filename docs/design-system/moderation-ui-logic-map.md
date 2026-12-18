# Карта логіки Angular-консолі модерації (для дизайну)

**Мета документа:** дати дизайнеру (Claude Design) повний опис того, що вміє бекенд модерації Learning: ролі, операції, поля, обмеження, стани й помилки. Дизайн має спиратися **тільки** на цей опис і не вигадувати функцій, яких немає в API. Чого бракує, перелічено окремо (§11), щоб це не потрапило в макети як готова функція.

**Що це за застосунок:** окремий Angular-застосунок «Learning moderation console» для персоналу платформи (модератори та адміністратори). Звичайні користувачі його не бачать. UI-бібліотека — **Spartan UI** (`spartan/ui` v1, Angular-порт shadcn: Tailwind, ті самі CSS-токени, компоненти Button, Card, Dialog, Alert Dialog, Data Table, Sidebar, Tabs, Badge, Input, Textarea, Select, Pagination, Breadcrumb, Skeleton, Sheet, Command тощо).

**Джерела в репозиторії:** `backend/schema/learning.graphql`, `backend/src/learning/domain/moderation/*`, `domain/platform/*`, `domain/constant/learning-errors.ts`, [FEATURE-SPEC](../specs/learning/FEATURE-SPEC-learning.md) FR-LEARN-012/013, [STATE-AND-ACCESS](../specs/learning/STATE-AND-ACCESS-learning.md). Закриті Next.js-PR #112 (ролі) і #123 (аудит): їхні гілки `feat/learning-platform-role-management-frontend` і `feat/learning-platform-audit-frontend` лишилися як референс для UX підтверджень і втрати доступу.

---

## 0. Як читати

- Тексти інтерфейсу — **англійською**, як в основному застосунку. Назви з позначкою *(proposed)* — пропозиції. Дизайнер може їх покращити, але зміст має лишитися тим самим.
- Коди помилок (`LAST_PLATFORM_ADMIN` …) — це те, що повертає бекенд. Для кожного коду дизайн має передбачити зрозуміле повідомлення в UI (§10).
- Кожна дія, що змінює дані, — це GraphQL-мутація з `reason`, `confirmation` і `idempotencyKey` (§9). Для дизайну це означає: **причина обов’язкова, явне підтвердження обов’язкове, повтор після збою безпечний**.
- Токени, теми й палітри — ті самі, що в основному фронтенді: `frontend/src/shared/styles/theme.css` і `palettes.css` (Blue, Indigo, Teal; світла й темна тема). Мапінг кольорів на токени — у [`redesign/README.md`](./redesign/README.md). Консоль має виглядати як частина того самого продукту.

---

## 1. Ролі та права

Платформні ролі не залежать від ролей в організаціях. Акаунт має **не більше однієї** ролі.

| Роль (enum) | Назва в UI *(proposed)* |
|---|---|
| `MODERATOR` | Moderator |
| `SENIOR_MODERATOR` | Senior moderator |
| `PLATFORM_ADMIN` | Platform administrator |

| Можливість (операція) | Moderator | Senior moderator | Platform admin |
|---|---|---|---|
| Переглянути опублікований **Public / Unlisted** тест або тему (`reviewLearningTest`, `reviewLearningTopic`) | ✅ | ✅ | ✅ |
| Переглянути **Private** тест або тему | ❌ | ❌ | ✅, лише з причиною (8–500 символів), пишеться в аудит |
| Переглянути вплив блокування лінії копій (`previewLearningTestLineageBlockImpact`) | ❌ | ✅ | ✅ (приватні деталі — з причиною) |
| Заблокувати тест і всі його копії-нащадки (`blockLearningTestLineage`) | ❌ | ✅ | ✅ |
| Закрити кейс модерації = зняти його блокування (`resolveLearningModerationCase`) | ❌ | ✅ | ✅ |
| Остаточно видалити тест або тему (`purgeLearningContent`) | ❌ | ❌ | ✅ |
| Переглянути, призначити, змінити чи відкликати ролі (`learningPlatformRoleAssignments`, `changeLearningPlatformRole`, `revokeLearningPlatformRole`) | ❌ | ❌ | ✅ |
| Переглянути журнал аудиту (`learningPlatformAuditEvents`) | ❌ | ❌ | ✅ |

**Правила, які дизайн має відобразити:**
- **Ніхто не модерує своє.** Персонал не може переглядати в межах кейсу, блокувати, закривати кейс чи видаляти, якщо йдеться про **власний** контент або кейс, який **ця сама людина відкрила**. Адміністратор теж не має обходу. У UI це окремий зрозумілий стан відмови («another staff member must handle this»), а не загальна помилка.
- **Чернетки недоступні нікому**, включно з адміністратором. Модерація бачить лише **опубліковані версії**.
- **Блокування не розширює права на перегляд.** Якщо на прев’ю блокування є приватні тести, а в людини немає прав на приватний перегляд, вона бачить тільки їхню **кількість**, без назв.
- **Права перевіряються на кожному запиті.** Якщо роль відкликали, поки сторінка відкрита, наступна дія отримає 403. UI має закрити привілейований екран, але **не розлогінювати** людину (§8.3).
- Адміністратор не може прибрати **останнього** адміністратора, включно з собою.

---

## 2. Структура застосунку *(proposed)*

Каркас: Spartan **Sidebar** зліва (як сайдбар основного застосунку в [`redesign/sidebar.md`](./redesign/sidebar.md)), шапка з Breadcrumb, у футері сайдбару — користувач.

| Розділ | Маршрут *(proposed)* | Хто бачить |
|---|---|---|
| Find content (головна) | `/` | усі ролі |
| Test review | `/tests/:testId` | усі ролі |
| Topic review | `/topics/:topicId` | усі ролі |
| Lineage block | `/tests/:testId/lineage` | Senior, Admin |
| Resolve case | `/cases/resolve` | Senior, Admin |
| Permanent deletion | `/deletion` | Admin |
| Platform roles | `/roles` | Admin |
| Audit log | `/audit` | Admin |
| Access denied | `/denied` | — |

Пункти, недоступні ролі, у навігації **приховані**. Про те, як консоль дізнається роль, див. §11, G1.

---

## 3. Find content (пошук контенту)

API **не має** пошуку чи черги модерації (§11, G2/G3). Контент знаходять за **ID** або вставленим **посиланням** з основного застосунку.

- Поле *(proposed)* «Test or topic link or ID». Розпізнає:
  - `…/learning/tests/<testId>` → тест;
  - `…/learning/topics/<topicId>` → тема;
  - `…/learning/topics/<topicId>/exercises/<testId>` → тема (і підсвітити вправу);
  - голий ID разом із перемикачем **Test / Topic**.
- Ліміт ID — 128 символів.
- Кнопка «Open review».
- Необов’язкове поле «Review reason» (8–500 символів) з підказкою: «Required only for private content. Only platform administrators can review private content.»
- Порожній стан: коротке пояснення, звідки брати посилання, і список «Recently opened» *(proposed, лише локально в браузері)*.

---

## 4. Перегляд тесту (`reviewLearningTest`)

**Вхід:** `testId`, необов’язковий `reason`.

**Відповідь:**
- `testId`, `versionNumber` (номер опублікованої версії);
- `visibility`: `PUBLIC | UNLISTED | PRIVATE`;
- `isRestricted`: чи діє блокування;
- `content`: **уся опублікована версія**: назва, опис, рівень, групи (назва, інструкція, спільний текст), питання 5 типів **разом із правильними відповідями й поясненнями**.

**Що показати:**
- **Шапка.** Назва, бейджі `Public / Unlisted / Private`, `Version N`, бейдж «Restricted», якщо `isRestricted`. Кнопка копіювання `testId`.
- **Тіло тесту лише для читання,** схоже на сторінку результату в основному застосунку, але без відповідей учня. Для кожного питання: номер, тип, prompt (rich text: заголовки, жирний, курсив, підкреслення, списки, цитати, посилання), а також правильна відповідь за типом:
  - Single choice: опції, правильна позначена;
  - Multiple choice: опції, правильні позначені;
  - Text answer: список «Accepted answers»;
  - Fill in the gaps: текст з пронумерованими пропусками, для кожного режим (typed / select) і прийняті відповіді або опції з правильною;
  - Matching: пари «ліве → праве».

  Пояснення «Explanation» — під питанням. Групи — з назвою, інструкцією й спільним текстом.
- **Зображення** вантажаться окремим захищеним запитом (POST із причиною), тож потрібні стани «Loading image…» і «Image unavailable».
- **Банер аудиту:** «Your review is recorded in the audit log.» Кожен перегляд потрапляє в аудит (`MODERATION_TEST_REVIEWED`).
- **Дії** (за роллю):
  - «Preview lineage block» → §6 (Senior, Admin);
  - «Permanently delete» → §8 (Admin).

**Стани й помилки:**
- Приватний тест для Moderator або Senior → `PRIVATE_REVIEW_REQUIRES_ADMIN`: «Only platform administrators can review private content.»
- Приватний тест для Admin без причини або з короткою → `INVALID_MODERATION_REVIEW_REASON`: показати поле причини прямо тут і кнопку «Review with reason».
- Тест, якого немає, ніколи не опублікований або видалений без кейсу → «Not found or not reviewable» (не розкривати, що саме).
- Самомодерація (`SELF_MODERATION_REVIEW`) → стан «You can't review this content» з поясненням.
- Без ролі → §8.3.

---

## 5. Перегляд теми (`reviewLearningTopic`)

**Відповідь:**
- `topicId`, `versionNumber`, `visibility`, `isRestricted`;
- `content`: назва, опис, рівень, **матеріали** (заголовки, абзаци, списки, цитати, зображення з підписом, посилання);
- `exercises[]`: для кожної вправи `testId`, `versionNumber`, `isRestricted` і `content` (повний тест, як у §4).

**Що показати:**
- Шапка теми, як у §4.
- Вкладки *(proposed)* **Materials** і **Exercises (N)**.
- Список вправ: номер, назва, бейдж «Restricted». Вправа розкривається inline (accordion) або відкривається у вкладці з тим самим поданням, що в §4. Біля вправи — дія «Preview lineage block» для її `testId` (Senior, Admin).
- Дії над темою: «Permanently delete topic» (Admin, §8).
- Помилки як у §4, плюс `SELF_MODERATION_TOPIC_REVIEW`.

---

## 6. Прев’ю блокування лінії копій (`previewLearningTestLineageBlockImpact`)

**Що таке лінія:** тест-«якір» і всі його незалежні копії-нащадки (копії в темах, копії копій). Блокування зачіпає **піддерево якоря**.

**Вхід:** `testId`, `first` (розмір сторінки, за замовчуванням 20, максимум 50), `afterTestId` (курсор), `reason` (обов’язкова для адміністратора, якщо якір приватний).

**Відповідь:**
- `totalTestCount`: скільки тестів буде заблоковано (усього);
- `blockedTestCount`: скільки вже заблоковано відкритим кейсом. **Якщо > 0, нове блокування відхиляється** (`LINEAGE_ALREADY_BLOCKED`);
- `entries[]`, лише ті тести, які людині дозволено бачити: `testId`, `title`, `authorUserId` (тільки ID, без імені — §11, G5), `visibility`, `isRestricted`;
- `scopeRevision`: версія структури лінії (потрібна для блокування);
- `hasNextPage`, `endCursor`. Сторінка може бути **порожньою, але `hasNextPage = true`**, бо тести, приховані правилами самомодерації, відфільтровано.

**Що показати:**
- **Зведення:** «N tests will be blocked» (`totalTestCount`). Під ним «M shown · K hidden (no permission or not published)» — тут K = `totalTestCount − кількість побачених записів`, рахується лише після завантаження всіх сторінок. До того — «more on next pages».
- **Таблиця** (Data Table): Title, Test ID, Author ID, Visibility, Status (Restricted / Active). Внизу «Load more» за курсором.
- **Попередження,** якщо `blockedTestCount > 0`: «Part of this lineage is already blocked. Continue in the existing moderation case.» Кнопка блокування недоступна.
- Якщо `scopeRevision` між сторінками змінився: банер «The lineage changed while you were reviewing it. Refresh the preview.» з кнопкою «Refresh», яка починає з першої сторінки.
- **Кнопка «Block lineage…»** відкриває діалог (§7).

**Помилки:**
- `SENIOR_MODERATION_ROLE_REQUIRED`;
- `SELF_OWNED_LINEAGE_PREVIEW` — у лінії є власний тест людини;
- `SELF_CASE_LINEAGE_PREVIEW`;
- `INVALID_MODERATION_REVIEW_REASON`.

---

## 7. Блокування лінії (`blockLearningTestLineage`)

**Вхід:** `testId`, `expectedScopeRevision` (з прев’ю), `reason` (8–500), `confirmation`, `idempotencyKey`.

**Діалог підтвердження** (Alert Dialog, destructive):
- Заголовок *(proposed)* «Block this lineage?».
- Текст: «N tests will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content.»
- Поле **Reason** (textarea, 8–500, лічильник символів).
- Чекбокс або введення для підтвердження *(proposed)*: «I understand this blocks N tests».
- Кнопки «Cancel» і «Block lineage» (destructive). Під час запиту — спінер і `aria-busy`.

**Успіх:**
- Повертає `caseId`, `affectedTestCount`, `rootLineageId`, `scopeRevision`.
- Показати екран або тост з **ID кейсу з кнопкою копіювання**. Це важливо: API не дає списку кейсів (§11, G2), тож ID потрібен, щоб потім закрити кейс.
- Дія «Resolve this case later…» веде на §8.1 з підставленим ID.

**Помилки:**
- `LINEAGE_BLOCK_SCOPE_CHANGED` / `LINEAGE_BLOCK_MEMBERSHIP_CHANGED` → «The lineage changed. Refresh the preview and confirm again.» Кнопка «Refresh preview». Введену причину зберегти.
- `LINEAGE_ALREADY_BLOCKED`.
- `SELF_OWNED_LINEAGE_BLOCK`, `SELF_CASE_LINEAGE_BLOCK`.
- `SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK`.
- Мережевий збій → «Retry» (той самий ключ, див. §9).

---

## 8. Кейси та остаточне видалення

### 8.1 Закрити кейс (`resolveLearningModerationCase`)

Закриття кейсу **знімає всі його блокування** (тестів і тем). Інші незалежні кейси лишаються в силі. Доказова копія контенту зберігається ще **30 днів**.

- **Форма** *(proposed)*: «Case ID» (вставити або підставити з §7 чи з аудиту), «Reason» (8–500), підтвердження в Alert Dialog: «Resolve this case? All restrictions from this case will be lifted. Content blocked by other cases stays blocked.»
- **Успіх:** `state` (`CLOSED`), `closedAt`, `evidenceExpiresAt`, `liftedTestRestrictionCount`, `liftedTopicRestrictionCount`. Показати картку-квитанцію: «Case closed · N test and M topic restrictions lifted · Evidence kept until {date}».
- **Помилки:**
  - `MODERATION_CASE_NOT_FOUND`;
  - `MODERATION_CASE_NOT_OPEN` («This case is already closed.»);
  - `SELF_OPENED_CASE_RESOLUTION` («You opened this case. Another staff member must resolve it.»);
  - `SELF_OWNED_CASE_RESOLUTION`;
  - `SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION`;
  - `MODERATION_CASE_SCOPE_UNRESOLVABLE`.

Переглянути деталі кейсу (що в ньому заблоковано, хто відкрив) API не дозволяє (§11, G2). Форма — лише за ID.

### 8.2 Остаточне видалення (`purgeLearningContent`, Admin)

Незворотне видалення тесту або теми разом зі спробами учнів.

- **Форма в «Danger zone»** (destructive-рамка): «Target» — перемикач **Test / Topic**, «Target ID» (або з кнопки на §4/§5), «Reason» (8–500).
- **Підтвердження введенням** *(proposed)*: «Type DELETE to confirm» (або ID цілі).
- **Текст:** «This permanently deletes the {test|topic} and all learner attempts. This cannot be undone.»
- **Успіх:** `purgedAt`, `purgedTestCount` (для теми це кількість тестів-вправ), `deletedAttemptCount`. Квитанція: «Deleted N tests and M attempts.»
- **Помилки:**
  - `CONTENT_PURGE_UNDER_MODERATION` — є відкритий кейс або активне блокування; спершу закрити кейс;
  - `CONTENT_PURGE_RETAINED_AS_EVIDENCE` — ще не минули 30 днів після закриття кейсу;
  - `CONTENT_PURGE_PINNED_IN_TOPIC` — тест входить у поточну опубліковану версію живої теми;
  - `SELF_OWNED_CONTENT_PURGE`;
  - `PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE`;
  - not found.

### 8.3 Втрата або відсутність доступу

- **Немає сесії** → власна сторінка входу консолі `/sign-in` з поверненням на запитаний шлях (рішення 2026-12-18; див. §11, G6).
- **Є сесія, але немає ролі** → сторінка «Access denied»: «Your account doesn't have a moderation role. Ask a platform administrator.» Кнопка «Back to Dash Stack».
- **Роль відкликали або понизили посеред роботи** (будь-яка відповідь `MODERATION_ROLE_REQUIRED`, `PLATFORM_ADMIN_REQUIRED`, `SENIOR_MODERATION_ROLE_REQUIRED*`):
  - закрити поточний привілейований екран і прибрати недоступні пункти навігації;
  - показати банер «Your moderation access changed. Some sections are no longer available.»;
  - сесію **не** завершувати;
  - вже показаний контент ховається.

---

## 9. Спільні правила для всіх змінних дій

- **Reason:** 8–500 символів після trim. Лічильник символів. Помилка під полем: «Reason must be 8 to 500 characters.»
- **Confirmation:** константа, яку UI надсилає лише після явного підтвердження в Alert Dialog. Користувач її не вводить: у UI це просто крок підтвердження.
- **Idempotency key:** UUID на одну спробу операції. Якщо відповіді немає (обрив мережі), кнопка «Retry» повторює **з тим самим ключем**: сервер поверне той самий результат без дубля. Якщо користувач змінив форму, створюється новий ключ.
- **Стани кнопки:**
  - idle;
  - submitting (спінер, `aria-busy`, форма заблокована);
  - failed (повідомлення + «Retry»);
  - succeeded (квитанція).
- **Квитанції** після успіху показують ID, дати й лічильники з відповіді та кнопку «Copy details».
- Подвійний клік не створює дубля (кнопка блокується).

---

## 10. Платформні ролі та аудит (Admin)

### 10.1 Список ролей (`learningPlatformRoleAssignments`)

- Курсорна пагінація: `first` (за замовчуванням 50, максимум 100), `afterUserId` → `assignments[]`, `hasNextPage`, `endCursor`. У UI — кнопка «Load more».
- Рядок: **User ID** (імені й email API не дає, §11, G5), **Role** (badge), **Revision** (технічне поле: не показувати як колонку, лише зберігати для дій).
- Дії в рядку: «Change role…», «Revoke…».
- Кнопка над таблицею: «Assign role…».
- Порожній стан неможливий (є щонайменше один адміністратор), але скелетон і помилку завантаження треба передбачити.

### 10.2 Призначити або змінити роль (`changeLearningPlatformRole`)

- **Поля:**
  - «User ID» (для нового призначення; ID існуючого акаунта, до 128 символів);
  - «Role» (Select з трьох ролей);
  - «Reason» (8–500).
- **Підтвердження:** «Give {role} to {userId}?» або «Change {userId} from {old} to {new}?». Окреме попередження, якщо дається `PLATFORM_ADMIN`: «Administrators can manage roles and permanently delete content.»
- **Успіх:** `changed`, `role`, `revision`. Якщо `changed = false`, показати нейтральну квитанцію «No change: the user already has this role.»
- **Помилки:**
  - `PLATFORM_ROLE_TARGET_NOT_FOUND` («No account with this ID.»);
  - `PLATFORM_ROLE_REVISION_CONFLICT` («This assignment changed. Reload the list and try again.» + «Reload»);
  - `LAST_PLATFORM_ADMIN` (при пониженні останнього адміністратора);
  - `PLATFORM_ADMIN_REQUIRED`;
  - `INVALID_PLATFORM_ROLE_CHANGE`.

### 10.3 Відкликати роль (`revokeLearningPlatformRole`)

- Reason і підтвердження: «Remove {role} from {userId}? They keep their normal account.»
- Якщо адміністратор відкликає роль у **себе**, додатково попередити, що він одразу втратить доступ до консолі (тоді спрацює §8.3).
- **Помилки:**
  - `LAST_PLATFORM_ADMIN` («The last platform administrator can't be removed. Assign another administrator first.»);
  - `PLATFORM_ROLE_REVISION_CONFLICT`;
  - `INVALID_PLATFORM_ROLE_REVOCATION`.

### 10.4 Журнал аудиту (`learningPlatformAuditEvents`)

- Курсорна пагінація: `first` (50, максимум 100), `after` → `events[]`, `hasNextPage`, `endCursor`. Нові записи — зверху. «Load more».
- **Колонки:**
  - **When** (`occurredAt`, локальний час + відносний);
  - **Action** (людська назва, див. нижче);
  - **Actor** (`actorKey`: `user:<id>` → «User <id>», `system:learning-platform-bootstrap` → «System (bootstrap)»);
  - **Target** (`targetKind` + `targetId`, з копіюванням; для `TEST`/`TOPIC` — посилання на §4/§5);
  - **Reason**;
  - **Kept until** (`expiresAt`: записи живуть 1 рік).
- **Фільтрів і пошуку API не має** (§11, G4).
- **Назви дій** *(proposed)*:

| `action` | Label |
|---|---|
| `PLATFORM_ADMIN_BOOTSTRAPPED` | First administrator set up |
| `PLATFORM_ROLE_ASSIGNED` | Role assigned |
| `PLATFORM_ROLE_CHANGED` | Role changed |
| `PLATFORM_ROLE_UNCHANGED` | Role unchanged |
| `PLATFORM_ROLE_REVOKED` | Role revoked |
| `MODERATION_TEST_REVIEWED` | Test reviewed |
| `MODERATION_TOPIC_REVIEWED` | Topic reviewed |
| `MODERATION_LINEAGE_BLOCK_PREVIEWED` | Lineage block previewed |
| `MODERATION_LINEAGE_BLOCKED` | Lineage blocked |
| `MODERATION_CASE_RESOLVED` | Case resolved |
| `MODERATION_TEST_PURGED` | Test permanently deleted |
| `MODERATION_TOPIC_PURGED` | Topic permanently deleted |

- `targetKind`: `USER`, `TEST`, `TOPIC`, `TEST_LINEAGE`, `MODERATION_CASE`.
- Для `MODERATION_CASE` (і для події `MODERATION_LINEAGE_BLOCKED`, де ціль — лінія) запропонувати дію «Resolve case…» з підставленим ID, якщо ID кейсу є в рядку.
- Причина для публічного перегляду записується як системне значення `PUBLIC_OR_UNLISTED_CONTENT_REVIEW` / `PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW`. Показувати як «Public content review» / «Public lineage preview» (сірим).

---

## 11. Прогалини API (не малювати як готові функції)

Дизайнер може запропонувати макет для такої функції, але тільки на окремій сторінці «Future (needs API)». Інакше — не малювати зовсім.

| # | Чого немає | Наслідок для UI сьогодні |
|---|---|---|
| G1 | Запиту «моя платформна роль» | Консоль не знає роль заздалегідь. Ролі доведеться визначати за помилками 403, а це погано для навігації. **Рекомендація:** додати на бекенді запит на кшталт `myLearningPlatformRole` перед реалізацією. Дизайн малює навігацію за ролями. |
| G2 | Списку та деталей кейсів модерації | Кейс закривають лише за ID (з квитанції блокування або з аудиту). Немає екрана «Open cases». |
| G3 | Скарг або репортів від користувачів і черги модерації | Немає inbox / queue. Контент шукають за посиланням або ID. |
| G4 | Фільтрів і пошуку в аудиті | Лише хронологічний список з «Load more». |
| G5 | Імен і email користувачів у ролях, аудиті та прев’ю (лише `userId`) | Показувати ID з копіюванням. Пошуку користувача для призначення ролі немає, потрібен точний ID. |
| G6 | Окремого механізму входу для Angular-застосунку | Вирішено 2026-12-18: консоль має власну сторінку входу (email і пароль, наявний `POST /api/auth/login`, без OAuth). Відкрито лише продакшн-домен, область cookie та CORS (TD-009). |
| G7 | Блокування **однієї** теми або одного тесту без лінії | Специфікація (FR-LEARN-013) передбачає це для всіх ролей, але API має тільки блокування лінії (Senior, Admin). Тому звичайний Moderator сьогодні може лише переглядати. |
| G8 | Повідомлень авторам про блокування | Не малювати. |

---

## 12. Екрани, які має намалювати дизайн

1. **Shell:** сайдбар із розділами за ролями, шапка з breadcrumb, футер з користувачем і бейджем ролі. Три варіанти навігації: Moderator / Senior / Admin. Світла й темна тема.
2. **Find content:** поле посилання або ID, перемикач Test/Topic, необов’язкова причина, порожній стан.
3. **Test review:** read-only тест із правильними відповідями для 5 типів, бейджі, банер аудиту, дії за роллю, стан «private — needs admin + reason».
4. **Topic review:** вкладки Materials / Exercises, розкриття вправи, Restricted-вправа.
5. **Lineage block preview:** зведення, таблиця, «Load more», банери «already blocked» і «lineage changed».
6. **Block lineage dialog** і квитанція з Case ID.
7. **Resolve case:** форма, діалог, квитанція, помилки самомодерації.
8. **Permanent deletion:** danger zone, введення для підтвердження, квитанція, три блокувальні помилки.
9. **Platform roles:** таблиця, діалоги Assign / Change / Revoke, попередження про адміністратора й про відкликання власної ролі, «No change», конфлікт ревізії.
10. **Audit log:** таблиця, назви дій, actor, посилання на ціль, «Load more».
11. **Стани:**
    - Access denied;
    - втрата доступу (банер);
    - «another staff member must handle this» (самомодерація);
    - not found;
    - помилка мережі з Retry;
    - скелетони таблиць і перегляду;
    - тости успіху.
12. **(Опційно)** сторінка «Future (needs API)» для G1–G3.

**Вимоги до всіх екранів:**
- desktop-first (1280–1440 px), але робоче на 768 px;
- клавіатурна навігація;
- видимий фокус;
- WCAG AA (контраст — див. нотатки 1–2 у [`redesign/README.md`](./redesign/README.md));
- небезпечні дії завжди в destructive-стилі й ніколи не стоять першою кнопкою за замовчуванням.
