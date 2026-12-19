# Ручне тестування в браузері — майстер-план

> **Виконавець:** AI-агент (Gemini) з нативним керуванням Chrome або людина-QA.
> **Тип:** ручне (exploratory + scripted) тестування UI в реальному браузері.
> **Обсяг:** усе, що описано в [карті логіки фронтенду](../../design-system/ui-logic-map.md): `(auth)`, `/user/settings/*`, `/vocab/*`, `/learning/*`, кореневий layout; консоль модерації `admin-moderation` (`http://localhost:4200`, [карта логіки модерації](../../design-system/moderation-ui-logic-map.md)).
> **Поза обсягом:** `(dashboard)` (organizations, tasks, calendar, labels), `(marketing)` (лендінг), операції без UI (видалення акаунта).
> **Ітерації:** Run 1 на поточному згенерованому UI → редизайн (Claude Design, логіка без змін) → оновлення назв у цьому плані → Run 2 (фінальний прогін на новому UI).
> **Статус:** редизайн злитий у `dev` (PR #187–#212), назви в плані оновлено. Перелік змін — у [§9](#9-зміни-ui-після-редизайну).

---

## 1. Структура плану

План побудований як **Епік → Задача (feature) → Тест-кейс**.

| Епік | Файл | Що покриває |
|---|---|---|
| E01 | [EPIC-01-shell-and-auth.md](EPIC-01-shell-and-auth.md) | Кореневий layout, захист маршрутів, sign-in/up, відновлення пароля, верифікація email, OAuth, сесія, шапка Learning і бічна панель |
| E02 | [EPIC-02-user-settings.md](EPIC-02-user-settings.md) | Profile, Appearance, Display, Notifications, Active sessions, Connected accounts |
| E03 | [EPIC-03-vocab-decks.md](EPIC-03-vocab-decks.md) | Каталог колод, My decks, створення, редактор, картки, імпорт/експорт, публікація, видимість |
| E04 | [EPIC-04-vocab-study.md](EPIC-04-vocab-study.md) | Перегляд колоди, фільтри Due/Starred, Flashcards, Learn, Match, гість і зареєстрований користувач |
| E05 | [EPIC-05-learning-test-authoring.md](EPIC-05-learning-test-authoring.md) | Створення тесту, редактор, групи, 5 типів питань, форматування, ліміти, збереження, конфлікти, публікація, видимість |
| E06 | [EPIC-06-learning-player-results.md](EPIC-06-learning-player-results.md) | Проходження тесту, оцінювання кожного типу, результати, гість, повторні спроби, мережа, протермінування |
| E07 | [EPIC-07-learning-catalogs-libraries.md](EPIC-07-learning-catalogs-libraries.md) | Каталоги Tests/Topics, пошук, фільтр рівня, сортування, пагінація, URL-стан, My tests / My topics |
| E08 | [EPIC-08-learning-topic-authoring.md](EPIC-08-learning-topic-authoring.md) | Створення теми, матеріали, зображення, копіювання вправ, порядок, видалення/відновлення вправ, публікація, видимість, видалення теми |
| E09 | [EPIC-09-learning-topic-study-access.md](EPIC-09-learning-topic-study-access.md) | Перегляд теми гостем/читачем, вкладки, вправи в темі, межі доступу (private/unlisted/public), зміни доступу під час проходження |
| E10 | [EPIC-10-cross-cutting.md](EPIC-10-cross-cutting.md) | Доступність (клавіатура, ARIA), адаптивність, темна тема, мережеві помилки, безпека (XSS, URL-схеми), консоль/мережа, продуктивність |
| E11 | [EPIC-11-moderation-console.md](EPIC-11-moderation-console.md) | Консоль модерації: вхід/вихід, доступ за ролями, втрата доступу, Find content, перегляд тесту й теми, приватний контент, перегляд і блокування лінії, закриття кейсу, остаточне видалення, платформні ролі, журнал аудиту, глобальні стани, теми, 768 px, доступність, ідемпотентний повтор |

**Обсяг:** 738 тест-кейсів (P0 — 289, P1 — 356, P2 — 93), з них E11 — 217 (P0 — 97, P1 — 89, P2 — 31).

Звіт про прогін заповнюється за шаблоном [RUN-REPORT-TEMPLATE.md](RUN-REPORT-TEMPLATE.md).

---

## 2. Конвенції тест-кейсів

**ID:** `E<епік>-<задача>-<номер>`, наприклад `E05-03-07`. ID не змінюються між прогонами. Нові кейси додаються в кінець задачі.

**Пріоритет:**
- **P0** — критичний шлях. Падіння блокує реліз (не можна увійти, не зберігається тест, неправильний бал, витік доступу).
- **P1** — важлива поведінка (валідація, стани помилок, межі, підтвердження).
- **P2** — другорядне (тексти, косметика, рідкісні межові випадки).

**Теги:**
- `[GUEST]` — виконати без входу (окремий профіль Chrome або Incognito).
- `[2TAB]` — потрібні дві вкладки або два браузерні профілі.
- `[2USER]` — потрібні два різні акаунти.
- `[NET]` — потрібна емуляція мережі в DevTools (Offline / Slow 3G / блокування запиту).
- `[DB]` — потрібен доступ до БД, щоб зсунути час (див. розділ 6). Без доступу → статус **Blocked**.
- `[MAIL]` — потрібен Mailpit (`http://localhost:8025`).
- `[A11Y]` — перевірка доступності.

**Статуси результату:** `Pass` · `Fail` · `Blocked` (не можна виконати; вказати причину) · `N/A` (функції немає в поточній збірці; вказати доказ) · `Skip` (свідомо пропущено; вказати причину).

**Правила виконання:**
1. Виконувати кейси в порядку епіків. Усередині епіку спочатку P0, потім P1, потім P2.
2. Перед кожним кейсом перевірити передумови. Якщо їх неможливо створити, ставити `Blocked`.
3. Під час усього прогону тримати DevTools відкритими (**Console** і **Network**). Будь-яка непередбачена помилка в консолі, відповідь `5xx` або дубль мутаційного запиту є дефектом, навіть якщо UI виглядає правильно.
4. Назви кнопок і полів у кроках наведені **точно, як у UI** (англійською). Якщо після редизайну назва змінилась, але дія та сама, ставити `Pass` і в примітці записати нову назву.
5. Не робити висновків «виглядає правильно». Очікуваний результат має бути видно на екрані, у мережі або після перезавантаження.
6. Усі дані, створені під час прогону, позначати префіксом прогону (розділ 4).

---

## 3. Підготовка середовища

### 3.1. Сервіси

Рекомендований варіант: локальний стек з окремою БД для QA.

1. PostgreSQL і Mailpit: `docker compose -f docker-compose.dev.yml up -d postgres mailpit` (Mailpit UI: `http://localhost:8025`).
2. `backend/.env` (на основі `backend/.env.example`). Обов’язкові змінні для цього плану:
   - `DATABASE_URL` — на QA-базу, **не** на продакшн;
   - `LEARNING_OPERATION_SIGNING_KEYS={"v1":"<base64-ключ>"}` (згенерувати `openssl rand -base64 32`) і `LEARNING_OPERATION_ACTIVE_KEY_VERSION=v1`. **Без них публікація, відкриття тесту та видимість у Learning падають з «Internal server error».** Це помилка налаштування, не дефект;
   - `STORAGE_PROVIDER=local` (завантаження зображень без AWS);
   - `SMTP_HOST=localhost`, `SMTP_PORT=1025` (листи йдуть у Mailpit);
   - `FRONTEND_URL=http://localhost:3000`;
   - `ENABLE_LOGS=true` (щоб бачити логи бекенду під час розслідування дефектів).
   - `UNSPLASH_ACCESS_KEY` — необов’язково. Без нього кейси Unsplash picker → `Blocked`.
   - `AUTH0_*` — необов’язково. Без них OAuth-кейси → `Blocked`.
3. Міграції та сиди:
   ```bash
   pnpm --filter backend exec prisma migrate deploy
   pnpm --filter backend seed
   pnpm --filter backend exec ts-node prisma/seed-e2e.ts
   ```
4. Запуск: `pnpm --filter backend dev` (API на `http://localhost:8000`) і `pnpm --filter frontend dev` (UI на `http://localhost:3000`).
5. Перевірка готовності: `http://localhost:3000/learning/tests` відкривається без помилки, у Network немає `5xx`.
6. Для E11 додатково: консоль `pnpm --filter admin-moderation start` (`http://localhost:4200`), `http://localhost:4200` у `CORS_ORIGINS` і платформні ролі персоналу — див. розділ «Підготовка» в [EPIC-11](EPIC-11-moderation-console.md).

### 3.2. Браузер

- Chrome (остання стабільна версія), десктоп 1440×900 як базовий viewport.
- Профіль **A** — основний автор. Профіль **B** — другий користувач. **Incognito** — гість.
- DevTools: Console (рівень *All*), Network (*Preserve log* увімкнено).

### 3.3. Обмеження частоти входів

Бекенд має throttler на вхід: приблизно **5 швидких спроб входу** поспіль дають `ThrottlerException` («Too Many Requests»). Не перелогінюватись без потреби. Якщо throttler спрацював, зачекати 60 секунд. Окремо throttler перевіряється лише в кейсі `E01-02-09`.

---

## 4. Тестові акаунти та дані

| Роль у плані | Email | Пароль | Звідки |
|---|---|---|---|
| **Автор A** | `learning-e2e@dashstack.app` | `secret42` | `seed-e2e.ts` |
| **Користувач B** | `review-e2e@dashstack.app` | `secret42` | `seed-e2e.ts` |
| **Сесії** | `sessions-e2e@dashstack.app` | `secret42` | `seed-e2e.ts` (для E02 Active sessions) |
| **Підключені акаунти** | `connected-e2e@dashstack.app` | `secret42` | `seed-e2e.ts` (для E02 Connected accounts) |
| **Додатковий** | `bart@simpson.com` | `secret42` | `seed.ts` |
| **Новий** | `qa+<prefix>@example.test` | на вибір (≥ 8 символів) | створюється в E01 через sign-up |

Платформні ролі для E11 (`ADM`, `SEN`, `MOD`, `NOR`) призначаються на цих же акаунтах за розділом «Підготовка» в [EPIC-11](EPIC-11-moderation-console.md).

**Префікс прогону:** `QA-R<номер прогону>-<YYYYMMDD-HHmm>`, наприклад `QA-R1-20261215-1400`. Додавати його в назви всіх колод, тестів і тем. В основних сидах немає Learning-контенту, тож усе створюється під час прогону.

**Бібліотека фікстур Learning (створити в E05 і перевикористовувати далі):**

| Ключ | Що це | Створюється в |
|---|---|---|
| `T-SINGLE` | Тест з 1 питанням Single choice (2 опції, правильна — Option 1), Public | E05-04 |
| `T-MIXED` | Тест з 5 питаннями всіх типів (див. E05-09), Public | E05-09 |
| `T-PRIVATE` | Опублікований тест, Private | E05-12 |
| `T-UNLISTED` | Опублікований тест, Unlisted | E05-12 |
| `T-DRAFT` | Збережена, ніколи не опублікована чернетка | E05-02 |
| `TOP-PUBLIC` | Тема з матеріалами, зображенням і 2 вправами, Public | E08 |

Записувати URL кожної фікстури у звіт: вони потрібні в E06–E09.

---

## 5. Шаблон дефекту

```markdown
**ID дефекту:** QA-R1-BUG-<NNN>
**Кейс:** E06-03-04
**Пріоритет:** P0 | P1 | P2   **Серйозність:** Blocker | Major | Minor | Trivial
**Середовище:** commit <sha>, Chrome <версія>, viewport, тема, акаунт/гість
**Маршрут:** /learning/tests/<id>
**Кроки:**
1. …
**Очікувано:** …
**Фактично:** …
**Докази:** скриншот / запис; Console (текст помилки); Network (запит, статус, тіло відповіді без секретів)
**Стабільність:** завжди | інколи (N з M)
```

Не вставляти у звіт cookies, токени, паролі чи значення з `.env`.

---

## 6. Кейси, що залежать від часу (`[DB]`)

Деякі правила Learning залежать від часу: відкриття тесту діє 24 год, результат зареєстрованого користувача зберігається 3 дні, результат гостя 24 год. Чекати не потрібно, можна зсунути час у **QA-базі**. CHECK-обмеження вимагають зсувати обидві колонки разом:

```sql
-- Відкриття старше 24 год (кейс «opening expired»)
UPDATE learning_test_openings
SET created_at = created_at - interval '25 hours',
    expires_at = expires_at - interval '25 hours'
WHERE id = (SELECT id FROM learning_test_openings ORDER BY created_at DESC LIMIT 1);

-- Результат зареєстрованого користувача старше 3 днів
UPDATE learning_test_attempts
SET submitted_at = submitted_at - interval '4 days',
    expires_at = expires_at - interval '4 days'
WHERE id = '<attemptId з URL /learning/results/<attemptId>>';
```

Запускати **лише** на QA-базі. Якщо доступу до БД немає, кейси `[DB]` позначати `Blocked` (їх також покривають інтеграційні тести бекенду).

---

## 7. Відомі прогалини UI (не дефекти цього прогону)

Записати як спостереження, без дефекту, якщо поведінка збігається з описаною:

- У шапці vocab немає посилання на `/learning` (лише Catalog / My decks / Create deck). Зворотний шлях є: у шапці Learning пункт **Decks** веде на `/vocab/catalog`. Бічна панель із посиланнями Learning є лише в `(dashboard)`.
- Кнопки «Add to my topic» на сторінці вправи публічної теми (FR-LEARN-004) в UI ще немає.
- В UI немає видалення акаунта (лише бекенд). Призначення платформних ролей і модерація є лише в консолі модерації (E11), не в основному застосунку.
- У редакторі тесту немає learner preview і drag-and-drop (лише кнопки Move), а також вставки зображень у питання (вимоги є у FR-LEARN-001, у UI ще ні).
- Режиму `test` у vocab немає в UI (`/vocab/decks/<id>/test` → очікувано помилка або 404).
- Два бренди: «Dash Stack» (auth і шапка Learning) і «Dash English» (vocab, title вкладки «Vocabulary | Dash English»).

---

## 8. Критерії завершення прогону

- Виконано 100 % кейсів P0 і P1. Кожен має статус, а для `Blocked`/`N/A`/`Skip` вказана причина.
- Немає відкритих дефектів Blocker або Major на P0-кейсах.
- Звіт за [шаблоном](RUN-REPORT-TEMPLATE.md) містить зведення, список дефектів і URL фікстур.
- Тестові дані з префіксом прогону видалені або перелічені у звіті.

---

## 9. Зміни UI після редизайну

Редизайн змінив вигляд, а не логіку. Майже всі тексти й доступні імена (aria-label) збережено. Нижче — усе, що змінилось у тому, як знайти елемент або що перевіряти.

| Де | Було | Стало | Кейси |
|---|---|---|---|
| `/learning/*` | Без спільної шапки | Верхня шапка: логотип «Dash Stack» (веде на `/learning/tests`), навігація «Main navigation»: **Decks**, **Tests**, **Topics**; активний пункт з `aria-current="page"`; праворуч перемикач теми, меню користувача або **Sign in**; на мобільному кнопка «Open menu» → «Learning mobile navigation» | E01-07 |
| Title вкладки Learning | «Learning tests» тощо | Шаблон «<сторінка> \| Dash Stack», наприклад «Learning tests \| Dash Stack» | E01-07-05 |
| Бічна панель `(dashboard)` | Групи General / Pages (Auth: Sign In, Sign Up, Forgot Password, OTP) / Other | Групи **Study** (Vocabulary: My Decks, Catalog, Create deck; Learning: Tests, My tests, Topics, My topics), **Workspace** (Organizations, Tasks, Calendar), **Account** (Settings); у футері меню користувача. Посилань на auth-сторінки більше немає | E01-07-06 |
| Редактор матеріалів теми | Текстові кнопки **Move up** / **Move down** / **Remove** | Іконки-стрілки та «×». Доступні імена: «Move material block N up», «Move material block N down», «Remove material block N» | E08-03-06 |
| Вправи в редакторі теми | Текстові кнопки **Move up** / **Move down** | Іконки-стрілки. Доступні імена: «Move <назва вправи> up» / «… down» | E08-06-01 |
| Сторінка теми | Немає посилання на редагування | **Edit topic** (outline, праворуч від заголовка) лише для автора теми. Поле API `OpenedLearningTopic.viewerCanEdit` (PR #214) | E09-01-10, E09-01-11 |
| Результат тесту | Текст «N / M points» | Кільце з відсотком і заголовок рівня 2 «N / M points» (текст той самий) | E06-03-01 |
| Плеєр | Кнопки й підказки під питаннями | Права колонка: картка з **Submit test** / **Retry same submission** / **Clear answers** та картка з **View latest result** або підказкою гостю; пігулка «This opening is valid for 24 hours» біля заголовка | E06 |
| Пігулки рівня і статусу | Текстові бейджі | Кольорові пігулки (рівень A1–C2, Draft / Published, Restricted); тексти ті самі | E07, E09-02-06 |
| Палітра Blue (за замовчуванням) | `--primary` #4880FF, `--muted-foreground` #B3B3B3 | #2F66E8 і #5F6670 (світла); у темній: primary #8DB2FF з темним текстом на кнопках, muted #CFCFCF (PR #213) | E10-01-05, E10-03-01 |

