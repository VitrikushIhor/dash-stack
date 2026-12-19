# E11 — Консоль модерації (admin-moderation)

**Мета:** працівники платформи входять в окрему Angular-консоль, бачать лише розділи своєї ролі, знаходять опублікований контент за посиланням або ID, переглядають його лише для читання, блокують лінію тестів, закривають кейс, остаточно видаляють контент, керують платформними ролями й читають журнал аудиту. Кожна змінна дія проходить шлях Reason → Alert Dialog → submitting → квитанція або помилка, а повтор після мережевої помилки не застосовує дію двічі.
**Застосунок:** `http://localhost:4200` (`pnpm --filter admin-moderation start`, проксі `/graphql` і `/api` на `http://localhost:8000`). Основний застосунок `http://localhost:3000` потрібен для фікстур і посилань.
**Маршрути:** `/sign-in`, `/denied`, `/`, `/tests/<testId>`, `/tests/<testId>/lineage`, `/topics/<topicId>`, `/topics/<topicId>?exercise=<testId>`, `/cases/resolve`, `/cases/resolve?caseId=<id>`, `/deletion`, `/deletion?kind=test|topic&targetId=<id>`, `/roles`, `/audit`.
**Фікстури, що потрібні:** з E05 і E08: `T-SINGLE`, `T-MIXED`, `T-PRIVATE`, `T-UNLISTED`, `T-DRAFT` (автор A), `TOP-PUBLIC` (A, з зображенням і ≥ 2 вправами), `T-B-PUBLIC` (B). Додатково див. таблицю фікстур нижче.
**Джерела правил:** [ARCHITECTURE.md §3–§10](../../admin-moderation/ARCHITECTURE.md), [дизайн консолі](../../design-system/moderation/README.md) (артборди `m01`–`m22`, особливо `m20` «Global states»), [карта логіки модерації](../../design-system/moderation-ui-logic-map.md) §1–§10.

---

## Підготовка

1. `backend/.env`: усе з README §3.1 плюс `CORS_ORIGINS`, що містить `http://localhost:4200` (як у `backend/.env.example`). Без цього кожен GraphQL-запит консолі падає з 403 «Request origin is not trusted». Це помилка налаштування, не дефект.
2. Запустити бекенд, основний застосунок і консоль. Готовність: `http://localhost:4200/sign-in` відкривається, у Network немає `5xx`.
3. Окремого сиду для персоналу ще немає (його додасть AM7-T2). Ролі створюються вручну:
   - ID акаунта: `SELECT id FROM "User" WHERE email = '<email>';` у QA-базі або `GET /api/me` → `id` у Network основного застосунку після входу;
   - перший адміністратор: `pnpm --filter backend learning:platform:bootstrap-admin` зі змінними `LEARNING_FIRST_PLATFORM_ADMIN_USER_ID=<id ADM>`, `LEARNING_FIRST_PLATFORM_ADMIN_REASON=<причина ≥ 8 символів>`, `LEARNING_FIRST_PLATFORM_ADMIN_CONFIRMATION=BOOTSTRAP_FIRST_PLATFORM_ADMIN`;
   - `SEN` і `MOD` призначає `ADM` на `/roles` (кейс E11-12-02). Якщо `/roles` не працює, решта епіку → `Blocked`.
4. Cookies не прив’язані до порту: вхід або вихід у консолі на `localhost` діє й в основному застосунку. Для різних ролей одночасно використовувати окремі профілі Chrome, а не вкладки одного профілю.
5. Обмеження частоти входу (README §3.3) діє і тут: не перелогінюватись без потреби.

**Ролі в плані:**

| Ключ | Роль | Акаунт | Як отримати |
|---|---|---|---|
| `ADM` | Platform administrator | `bart@simpson.com` | bootstrap-скрипт (крок 3) |
| `ADM2` | Platform administrator (другий) | `sessions-e2e@dashstack.app` | лише для E11-12-10, E11-12-11: `ADM` призначає, після кейсу повертає `MOD` |
| `SEN` | Senior moderator | `review-e2e@dashstack.app` (Користувач B) | `ADM` на `/roles` |
| `MOD` | Moderator | `sessions-e2e@dashstack.app` | `ADM` на `/roles` |
| `NOR` | без платформної ролі | `connected-e2e@dashstack.app` | нічого не робити |
| `A` | автор контенту, без ролі | `learning-e2e@dashstack.app` | — |

`SEN` навмисно є автором `T-B-PUBLIC`: на ньому перевіряється заборона модерувати власний контент.

**Додаткові фікстури епіку:**

| Ключ | Що це | Створюється |
|---|---|---|
| `T-ADM` | Опублікований Public-тест, автор `ADM` | Як `ADM` в основному застосунку за E05-04 |
| `L-SMALL` | Лінія `T-SINGLE`: оригінал і ≥ 1 копія (вправа в `TOP-PUBLIC`) | Уже є після E08 |
| `L-BIG` | Лінія з ≥ 21 тестом (оригінал і копії у темах, включно з копіями копій) | Як A: додати тест як вправу в кілька тем (ліміт 50 вправ на тему). Без неї кейси пагінації → `Blocked` |
| `L-HIDDEN` | Лінія, де частина копій прихована від модератора (чернетки або приватні копії іншого автора) | Як B: скопіювати `T-SINGLE` у власну неопубліковану тему. Без неї → `Blocked` |
| `CASE-1` | Case ID з квитанції блокування `SEN` (E11-09-05) | E11-09 |
| `CASE-2` | Case ID з блокування лінії `T-B-PUBLIC`, виконаного `ADM` | E11-10-08 |

**Час (`[DB]`, правило 30 днів).** Закритий кейс тримає копію доказів 30 днів, і весь цей час контент не можна остаточно видалити. Щоб не чекати, зсунути обидві дати кейсу в QA-базі (CHECK вимагає `closed_at` у закритого кейсу):

```sql
UPDATE learning_moderation_cases
SET closed_at = closed_at - interval '31 days',
    evidence_expires_at = evidence_expires_at - interval '31 days'
WHERE id = '<Case ID>';
```

---

## E11-01 Вхід і вихід

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-01-01 | P0 | `[GUEST]` Відкрити `http://localhost:4200/`. | Перенаправлення на `/sign-in?returnUrl=%2F` (або `/sign-in`). Title вкладки «Sign in · Dash Stack». Немає бічної панелі й шапки. Над карткою щит і «Dash Stack · Learning moderation», праворуч угорі кнопка «Theme and palette». |
| E11-01-02 | P0 | Перевірити картку входу. | Заголовок «Sign in», опис «For platform staff. Use your Dash Stack account.», поля **Email** і **Password**, посилання **Forgot password?**, кнопка **Sign in** на всю ширину. Фокус одразу в полі Email. Немає OAuth, реєстрації й «remember me». |
| E11-01-03 | P0 | Увійти як `ADM`. | Під час запиту кнопка «Signing in…» зі спінером і `aria-busy`, поля заблоковані. Один `POST /api/auth/login`, далі запит ролі `MyLearningPlatformRole`. Перехід на `/` (Find content). |
| E11-01-04 | P0 | `[GUEST]` Відкрити `/audit`, увійти як `ADM`. | Після входу відкривається `/audit`, а не `/`. |
| E11-01-05 | P1 | Натиснути **Sign in** з порожніми полями. | Під Email «Enter a valid email address.», під Password «Enter your password.». Фокус у Email. Запит не відправляється. |
| E11-01-06 | P1 | Email `not-an-email`, будь-який пароль. | «Enter a valid email address.» під полем, запиту немає. |
| E11-01-07 | P0 | Правильний email `ADM`, неправильний пароль (≥ 8 символів). | Destructive-alert над кнопкою «Wrong email or password.» (`role="alert"`). Email лишається, поле Password очищене. |
| E11-01-08 | P1 | Пароль коротший за 8 символів. | Те саме «Wrong email or password.» (бекенд відповідає `400`). |
| E11-01-09 | P2 | Неверифікований акаунт (новий `qa+<prefix>@example.test` з E01 до підтвердження email). | «Verify your email first» / «Open the link we sent you, then sign in again.». Якщо такого акаунта немає → `Blocked`. |
| E11-01-10 | P2 | 5–6 невдалих спроб поспіль. | «Too many attempts» / «Wait a minute and try again.». Зачекати 60 с перед наступними кейсами. |
| E11-01-11 | P1 | `[NET]` Offline, натиснути **Sign in**. | «Couldn’t reach the server» / «Check your connection and try again.». Email лишається, пароль очищено. |
| E11-01-12 | P1 | Двічі швидко натиснути **Sign in** (або Enter двічі). | Рівно один `POST /api/auth/login`. |
| E11-01-13 | P1 | Натиснути **Forgot password?**. | Відкривається `http://localhost:3000/forgot-password` основного застосунку. |
| E11-01-14 | P0 | `[GUEST]` Відкрити `/sign-in?returnUrl=//evil.example`, увійти. Повторити з `returnUrl=https://evil.example`, `returnUrl=/\evil.example`, `returnUrl=/sign-in`. | Щоразу перехід на `/` консолі. Жодного переходу на інший хост. |
| E11-01-15 | P1 | Увійшовши як `ADM`, відкрити `/sign-in`. | Одразу перенаправлення на `/`. |
| E11-01-16 | P0 | Як `ADM`: меню акаунта у футері бічної панелі («Account menu») → **Sign out**. | `POST /api/auth/logout`, перехід на `/sign-in`. Кнопка «Назад» у браузері не показує вміст консолі (знову `/sign-in`). |
| E11-01-17 | P1 | `[NET]` Заблокувати `/api/auth/logout` (Network request blocking), натиснути **Sign out**. | Тост «Couldn’t sign out. Try again.». Сесія лишається, сторінка не змінюється. |
| E11-01-18 | P2 | Вийти з консолі, оновити вкладку основного застосунку `http://localhost:3000`. | Основний застосунок теж без сесії (спільні cookies на `localhost`, ARCHITECTURE §9.1). Записати як спостереження. |
| E11-01-19 | P2 | Футер бічної панелі після входу. | Ініціали, ім’я акаунта (ім’я + прізвище, або email) і бейдж ролі: «Platform administrator» / «Senior moderator» / «Moderator». Якщо `/api/me` заблоковано `[NET]`, лишається лише бейдж ролі, консоль працює. |

## E11-02 Доступ за ролями

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-02-01 | P0 | Увійти як `MOD`. | Бічна панель: група **Content** → **Find content**. Груп **Cases** і **Administration** немає (прибрані, а не disabled). Бейдж «Moderator». |
| E11-02-02 | P0 | Увійти як `SEN`. | **Content** → **Find content**; **Cases** → **Resolve case**. Немає **Permanent deletion** і групи **Administration**. Бейдж «Senior moderator». |
| E11-02-03 | P0 | Увійти як `ADM`. | **Content** → **Find content**; **Cases** → **Resolve case**, **Permanent deletion**; **Administration** → **Platform roles**, **Audit log**. Бейдж «Platform administrator». |
| E11-02-04 | P0 | Увійти як `NOR`. | Перехід на `/denied`, title «Access denied · Dash Stack». Картка «Access denied» / «Your account doesn’t have a moderation role. Ask a platform administrator.» з **Back to Dash Stack** і **Sign out**. Бічної панелі немає. |
| E11-02-05 | P1 | На `/denied`: **Back to Dash Stack**. Потім повернутись і натиснути **Sign out**. | Перше веде на `http://localhost:3000`. Друге: `POST /api/auth/logout` і перехід на `/sign-in`. |
| E11-02-06 | P0 | Як `MOD` вручну відкрити `/cases/resolve`, `/deletion`, `/roles`, `/audit`, `/tests/<T-SINGLE>/lineage`. | Щоразу перенаправлення на `/`. Вміст сторінок і їхні запити в Network не з’являються. |
| E11-02-07 | P0 | Як `SEN` вручну відкрити `/deletion`, `/roles`, `/audit`. | Перенаправлення на `/`. `/cases/resolve` і `/tests/<id>/lineage` відкриваються. |
| E11-02-08 | P1 | Як `NOR` вручну відкрити `/`, `/tests/<T-SINGLE>`, `/audit`. | Щоразу `/denied`. |
| E11-02-09 | P1 | Як будь-яка роль відкрити неіснуючий шлях `/foo/bar`. | Перенаправлення на `/`. |
| E11-02-10 | P1 | Як `ADM` пройти пункти бічної панелі. | Активний пункт має `aria-current="page"` і виділення. На `/tests/<id>`, `/topics/<id>` і `/tests/<id>/lineage` активним лишається **Find content**. Title вкладки «<сторінка> · Dash Stack». |
| E11-02-11 | P1 | Як `SEN` відкрити `/tests/<T-SINGLE>/lineage` через **Preview lineage block**. | Breadcrumb «Find content › Test review › Lineage block». Перші два — посилання, останній — поточна сторінка. |

## E11-03 Втрата доступу та завершення сесії

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-03-01 | P0 | `[2USER]` Профіль 1: `SEN` на `/cases/resolve`. Профіль 2: `ADM` змінює роль `SEN` на Moderator. Профіль 1: заповнити форму й підтвердити закриття кейсу. | Помилка ролі → консоль перечитує роль. Сторінку закрито, відкривається `/` з банером (`role="alert"`) «Your moderation access changed. Some sections are no longer available.» / «The page you were on was closed. You are still signed in.» з **Go to Find content**. У бічній панелі лише **Find content**, бейдж «Moderator». Сесія не завершена. |
| E11-03-02 | P1 | Після E11-03-01 натиснути **Go to Find content**, або перейти на іншу сторінку. | Банер зникає. |
| E11-03-03 | P0 | `[2USER]` Профіль 1: `SEN` на `/tests/<T-SINGLE>/lineage`. Профіль 2: `ADM` відкликає роль `SEN`. Профіль 1: **Load more**, **Refresh** або **Block lineage…** → підтвердити. | Роль перечитується як відсутня → `/denied` («Access denied»). Привілейовані дані не лишаються на екрані. |
| E11-03-04 | P1 | Після E11-03-01 / E11-03-03 повернути `SEN` роль Senior moderator (`ADM` на `/roles`). `SEN` оновлює сторінку. | Знову бачить **Resolve case**. |
| E11-03-05 | P1 | Як `ADM` у DevTools → Application → Cookies видалити лише `access_token`, потім натиснути пункт меню (наприклад **Audit log**). | Один `POST /api/auth/refresh`, далі запит повторюється й сторінка відкривається без переходу на вхід. |
| E11-03-06 | P0 | Видалити обидва cookies `access_token` і `refresh_token`, відкрити інший розділ консолі. | Перехід на `/sign-in?returnUrl=<поточний шлях>`. Після входу повернення на той самий шлях. |
| E11-03-07 | P2 | Видалити `access_token`, швидко відкрити сторінку з кількома запитами (наприклад тему з зображеннями). | Рівно один `POST /api/auth/refresh` на всі паралельні запити. |
| E11-03-08 | P1 | Самопомилки (`SELF_*`) з E11-05-09, E11-08-09, E11-10-07. | Показується стан екрана «Another staff member must handle this» / «You can’t review this content». Банера втрати доступу немає, бічна панель не змінюється. |

## E11-04 Find content

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-04-01 | P0 | Як `MOD` відкрити `/`. | Над заголовком «Content», заголовок «Find content», опис «Open a published test or topic by its link or ID. There is no moderation queue: content is found by link or ID.». Поле «Test or topic link or ID» з підказкою форматів, перемикач «Content type for a bare ID» (**Test** / **Topic**, за замовчуванням Test), поле «Review reason (optional)» з лічильником «0 / 500», кнопка **Open review**. Нижче картка «Where to find a link» з 3 кроками. |
| E11-04-02 | P0 | Вставити `http://localhost:3000/learning/tests/<T-SINGLE>` → **Open review**. | Під полем «Recognised: Test `<id>`». Перехід на `/tests/<id>`. |
| E11-04-03 | P0 | Вставити посилання на `TOP-PUBLIC`. | «Recognised: Topic `<id>`», перемикач сам стає **Topic**. **Open review** → `/topics/<id>`. |
| E11-04-04 | P0 | Вставити посилання на вправу `…/learning/topics/<topicId>/exercises/<testId>`. | «Recognised: Topic `<topicId>` · exercise `<8 символів>…` will be highlighted». **Open review** → `/topics/<topicId>?exercise=<testId>`. |
| E11-04-05 | P0 | Вставити голий ID `T-SINGLE` з перемикачем **Test**; потім голий ID `TOP-PUBLIC` з **Topic**. | Відкриваються `/tests/<id>` і `/topics/<id>` відповідно. |
| E11-04-06 | P1 | Варіанти посилання: без схеми (`localhost:3000/learning/tests/<id>`), з `/` в кінці, з `?x=1` і `#y`, з іншим хостом. | Усі розпізнаються як той самий тест. |
| E11-04-07 | P1 | Порожнє поле → **Open review**. | «Enter a test or topic link, or an ID.» під полем, фокус у полі, переходу немає. |
| E11-04-08 | P1 | Посилання не на Learning: `http://localhost:3000/vocab/catalog`, `…/learning/tests/new`, `…/learning/topics/<id>/edit`, `javascript:alert(1)`. | «This isn’t a Dash Stack test, topic or exercise link.». Переходу немає, alert не спрацьовує. |
| E11-04-09 | P1 | Голий ID з пробілом усередині (`abc def`) і ID з 129 символів. | «IDs are 1 to 128 characters, without spaces.». 128 символів приймаються. |
| E11-04-10 | P0 | Review reason «short» (5 символів) → **Open review**. | Під полем «Reason must be 8 to 500 characters.» (як `m03`), фокус у полі причини, переходу немає. |
| E11-04-11 | P1 | Review reason з 8 пробілів і 7 літер; потім 501 символ. | Обидва відхилені тим самим повідомленням (обрізання пробілів, ліміт 500). Лічильник показує довжину введеного тексту. |
| E11-04-12 | P0 | Валідна причина (≥ 8 символів) → **Open review** на Public-тест. | Причина **не** з’являється в URL. Перехід відбувається. |
| E11-04-13 | P1 | Відкрити 2–3 різні тести/теми, повернутись на `/` з порожнім полем. | «Recently opened · this browser only»: найновіше зверху, бейдж Test/Topic, назва (після завантаження перегляду) або ID моноширинним шрифтом, короткий ID і відносний час («2 minutes ago»). |
| E11-04-14 | P1 | Відкрити той самий тест двічі; відкрити 11 різних елементів. | Дублікат один (піднімається вгору). У списку не більше 10 записів. |
| E11-04-15 | P1 | Клік по запису в «Recently opened». | Відкривається перегляд (для вправи — з `?exercise=`). Запис піднімається вгору. |
| E11-04-16 | P2 | **Clear** у «Recently opened». Оновити сторінку. | Список зникає й не повертається. `localStorage` → ключ `am.recentlyOpened` видалено. |
| E11-04-17 | P2 | Почати вводити текст у поле посилання. | Картка «Where to find a link» і «Recently opened» ховаються, поки поле не порожнє. |
| E11-04-18 | P2 | Профіль Incognito / інший профіль Chrome. | «Recently opened» порожній (лише цей браузер). |

## E11-05 Перегляд тесту

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-05-01 | P0 | Як `MOD` відкрити `T-MIXED`. | Під час завантаження скелетон перегляду (`m20`, sr-only «Loading…»). Далі: «Test review · read only», назва, бейджі видимості («Public»), «Version N», повний Test ID з кнопкою копіювання. Інформаційний банер «Your review is recorded in the audit log.» / «Only the published version is shown. Drafts are not available to moderation.». |
| E11-05-02 | P0 | Вміст `T-MIXED`. | «Published content», «Description», «Questions» «N in M groups». Групи «Part 1 · <назва>» з інструкцією і спільним текстом. Усі 5 типів питань («Question N») з позначкою «Correct» на правильних відповідях, «Explanation», «Accepted answers», таблиця «Gap answers» (Gap / Mode / Accepted answers / options, режими «Typed» / «Select», « · correct»), matching-пари. Жодного поля вводу чи кнопки відправки: лише читання. |
| E11-05-03 | P0 | Як `MOD` на `T-MIXED`. | Немає **Preview lineage block** і **Permanently delete**. |
| E11-05-04 | P0 | Як `SEN`. | Є **Preview lineage block** (веде на `/tests/<id>/lineage`), немає **Permanently delete**. |
| E11-05-05 | P0 | Як `ADM`. | Є **Preview lineage block** і **Permanently delete** (destructive outline). Друге веде на `/deletion?kind=test&targetId=<id>`. |
| E11-05-06 | P0 | Відкрити `T-DRAFT` (ніколи не опублікований) і неіснуючий ID. | «Not found or not reviewable» / «Check the link or ID. Only published tests and topics can be reviewed.» з **Back to Find content**. |
| E11-05-07 | P1 | Відкрити ID теми як тест (`/tests/<TOP-PUBLIC>`). | «Not found or not reviewable». |
| E11-05-08 | P0 | Заблокований тест (після E11-09-05) відкрити як `ADM`. | Бейдж «Restricted» (destructive, з іконкою), вміст показано. |
| E11-05-09 | P0 | Як `SEN` відкрити власний `T-B-PUBLIC`. | «You can’t review this content» / «Another staff member must handle this.» з **Back to Find content**. Вміст не показано ні в UI, ні у відповіді в Network. |
| E11-05-10 | P1 | **Copy test ID**. | ID у буфері, тост «Copied» / «Test ID copied.». |
| E11-05-11 | P0 | Як `ADM` відкрити тест один раз, потім у `/audit` знайти записи. | Рівно один запис «Test reviewed» на одне відкриття. Перемикання вкладок браузера, повернення фокусу, очікування 1 хв не додають записів. |
| E11-05-12 | P1 | `[NET]` Offline, відкрити тест. Повернути мережу, **Retry**. | Картка «Couldn’t reach the server» / «Retrying is safe: nothing is applied twice.» (`role="alert"`) з **Retry**. Після Retry тест відкривається. |
| E11-05-13 | P2 | Відкрити Unlisted-тест `T-UNLISTED` як `MOD`. | Відкривається, бейдж «Unlisted». |

## E11-06 Перегляд теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-06-01 | P0 | Як `MOD` відкрити `TOP-PUBLIC`. | «Topic review · read only», назва, бейджі, «Version N», Topic ID з копіюванням, банер аудиту. Вкладки «Topic content»: **Materials** (активна) і **Exercises (N)**, де N — кількість вправ. |
| E11-06-02 | P0 | Вкладка **Materials**. | Заголовки, абзаци, списки, цитати, жирний/курсив/підкреслення, посилання й зображення з підписом, як в опублікованій версії. |
| E11-06-03 | P1 | Зображення в матеріалах. | Поки вантажиться — «Loading image…» (`role="status"`). Далі зображення з `alt` = підпис. Запит `POST /api/learning/media/<assetId>/review/topics/<topicId>`, зображення з `blob:`-URL. |
| E11-06-04 | P1 | `[NET]` Заблокувати запит медіа і перезавантажити тему. | Пунктирна рамка «Image unavailable» на місці зображення, решта матеріалів на місці. |
| E11-06-05 | P1 | Посилання в матеріалах (`https://…`). | Відкривається в новій вкладці, `rel="noopener noreferrer"`. Посилання з не-http(s) адресою (`javascript:`, відносне) показане як звичайний текст. |
| E11-06-06 | P0 | Вкладка **Exercises (N)**. | Акордеон: номер, назва вправи, бейдж «Active» або «Restricted», «Version N», короткий Test ID з копіюванням. Можна розгорнути кілька вправ одночасно. Розгорнута вправа показує повний вміст тесту лише для читання. |
| E11-06-07 | P0 | Перемикання вкладок і розгортання вправ, потім `/audit` (як `ADM`). | Один запис «Topic reviewed» на відкриття теми. Вкладки й акордеон не роблять нових запитів `reviewLearningTopic`. |
| E11-06-08 | P0 | Відкрити посилання на вправу з E11-04-04. | Одразу вкладка **Exercises**, потрібна вправа розгорнута, виділена рамкою, прокручена вгору екрана, фокус на її заголовку-кнопці. |
| E11-06-09 | P1 | `/topics/<TOP-PUBLIC>?exercise=unknown`. | Параметр ігнорується: вкладка **Materials**. |
| E11-06-10 | P0 | Ролі: `MOD`, `SEN`, `ADM` на `TOP-PUBLIC`. | `MOD`: без **Preview lineage block** у вправах і без **Permanently delete topic**. `SEN`: **Preview lineage block** у кожній вправі (веде на `/tests/<testId>/lineage`), без видалення. `ADM`: обидві дії; **Permanently delete topic** веде на `/deletion?kind=topic&targetId=<id>`. |
| E11-06-11 | P1 | Тема без матеріалів / без вправ (створити як A, опублікувати). | «There are no materials for this topic yet.» / «This topic has no exercises.». |
| E11-06-12 | P1 | Тема зі вправою, лінію якої заблоковано (після E11-09-05). | Вправа з бейджем «Restricted». |
| E11-06-13 | P1 | Неопублікована тема й неіснуючий ID. | «Not found or not reviewable» з **Back to Find content**. |
| E11-06-14 | P1 | Як `SEN` власна опублікована тема (створити як B). | «You can’t review this content» / «Another staff member must handle this.». |
| E11-06-15 | P2 | Тема з > 20 зображеннями: прокрутити матеріали повільно. | Зображення вантажаться лише при появі в області перегляду. Немає `429` від медіа-ендпоінта при звичайній прокрутці. Якщо такої теми немає → `Blocked`. |

## E11-07 Приватний контент і причина перегляду

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-07-01 | P0 | Як `MOD` і `SEN` відкрити `T-PRIVATE` (з причиною і без). | «Only platform administrators can review private content.» / «This test is private. Ask a platform administrator if it needs a review.» з **Back to Find content**. Вмісту немає ні в UI, ні в Network. |
| E11-07-02 | P0 | Як `ADM` відкрити `T-PRIVATE` без причини. | Картка «Private content needs a reason» / «Reviewing private content is recorded with your reason in the audit log.» з полем Reason і **Review with reason**. |
| E11-07-03 | P0 | У картці E11-07-02 ввести причину ≥ 8 символів → **Review with reason**. | Тест відкривається. Замість синього банера — жовтий «Private content · reviewed with reason» з цитатою причини «“<причина>” Your review is recorded in the audit log.». |
| E11-07-04 | P1 | У картці E11-07-02 причина з 7 символів → **Review with reason**. | «Reason must be 8 to 500 characters.», запиту немає. |
| E11-07-05 | P0 | Як `ADM` на Find content: посилання на `T-PRIVATE` + Review reason ≥ 8 символів → **Open review**. | Тест відкривається одразу з жовтим банером і цією причиною (причина передана без URL). |
| E11-07-06 | P1 | Під час введення причини в картці E11-07-02 стежити за Network. | Жодного запиту, поки не натиснуто **Review with reason**. |
| E11-07-07 | P0 | Як `ADM` приватна тема (зробити `TOP-PUBLIC`-копію Private) з причиною. | Те саме для теми: детальний текст «This topic is private. …» для `MOD`/`SEN`; для `ADM` — жовтий банер із причиною, а зображення вантажаться (запит медіа містить цю причину). |
| E11-07-08 | P1 | Як `ADM` у `/audit` знайти запис перегляду `T-PRIVATE` і запис перегляду Public-тесту. | Для приватного — введена причина. Для публічного, відкритого без причини, — сірий системний текст «Public content review». |

## E11-08 Попередній перегляд блокування лінії

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-08-01 | P0 | Як `SEN` на перегляді `T-SINGLE` → **Preview lineage block**. | `/tests/<id>/lineage`. Заголовок «Test lineage» / «Lineage block preview» з поясненням про лінію. Під час завантаження скелетон підсумку й таблиці. Далі картка підсумку: «Lineage of `<id…>` · root `<id…>`», «N tests will be blocked» (або «1 test …»), рядок показаних тестів, **Refresh**. |
| E11-08-02 | P0 | Таблиця для `L-SMALL`. | Підпис «Tests in this lineage». Колонки Title / Test ID / Author ID / Visibility / Status. ID моноширинні, скорочені, з копіюванням. Status «Active». Внизу **Back to test review** (ghost) і останньою **Block lineage…** (destructive). |
| E11-08-03 | P0 | `L-SMALL` (усе на одній сторінці). | Рядок «M shown · K hidden (no permission or not published)», де M = кількість рядків, K = N − M. **Load more** немає. |
| E11-08-04 | P0 | `L-BIG` (≥ 21 тест). | Спершу 20 рядків і «20 shown · more on next pages», кнопка **Load more**. Після **Load more** рядки додаються, без дублів. Коли сторінок більше немає — рядок із K hidden і кнопка зникає. |
| E11-08-05 | P1 | `L-HIDDEN`: сторінка, де всі тести приховані, а далі є ще. | Картка «No tests you can see on this page» / «Some tests are hidden from you. Load more to continue.» з **Load more** замість порожньої таблиці. Якщо фікстури немає → `Blocked`. |
| E11-08-06 | P0 | `[2USER]` `SEN` завантажив першу сторінку `L-BIG`. A додає ще одну копію тесту в тему й публікує. `SEN` → **Load more**. | Нові рядки не додаються. Банер «The lineage changed while you were reviewing it. Refresh the preview.» / «Loaded pages came from different versions of the lineage.» з **Refresh**. **Block lineage…** disabled. Після **Refresh** — перша сторінка з новим N. |
| E11-08-07 | P0 | Лінія, частина якої вже заблокована (після E11-09-05 відкрити ту саму лінію як `ADM`). | Alert «Part of this lineage is already blocked. Continue in the existing moderation case.» / «N tests in this lineage are blocked by an open case. A new block is not possible until that case is resolved.» з **Resolve a case…** (веде на `/cases/resolve`). **Block lineage…** disabled. |
| E11-08-08 | P0 | Як `ADM` лінія `T-PRIVATE`. | Замість таблиці — поле Reason і **Preview with reason**. Після валідної причини перегляд відкривається. Кожен наступний **Load more** надсилає ту саму причину. |
| E11-08-09 | P0 | Як `SEN` лінія власного `T-B-PUBLIC`. | «Another staff member must handle this» / «This lineage contains a test you wrote, or it is covered by a case you opened.» з **Back to test review**. |
| E11-08-10 | P1 | Як `SEN` лінія, заблокована власним `CASE-1`. | Та сама картка самомодерації (кейс, відкритий собою). Записати фактичний стан. |
| E11-08-11 | P1 | `/tests/<неіснуючий>/lineage`. | «Not found or not reviewable» / «Check the link or ID. Only published content can be reviewed.» з **Back to test review**. |
| E11-08-12 | P1 | `[NET]` Offline на відкритті сторінки. Повернути мережу, **Retry**. | Повна картка «Couldn’t reach the server» з **Retry**. Після Retry — перша сторінка. |
| E11-08-13 | P1 | `[NET]` `L-BIG`: перша сторінка завантажена, Offline, **Load more**. Повернути мережу, **Retry**. | Рядки лишаються. Під таблицею inline-alert «Couldn’t reach the server» з **Retry**. Retry запитує той самий курсор, рядки не дублюються. |
| E11-08-14 | P0 | Як `ADM` відкрити перегляд лінії, натиснути **Load more** один раз, потім `/audit`. | По одному запису «Lineage block previewed» на кожну завантажену сторінку. Введення причини, очікування й перемикання вкладок браузера записів не додають. |
| E11-08-15 | P2 | Довгі назви в таблиці; таблиця з > 10 рядками. | Назви обрізаються з «…», висота таблиці не більше 10 рядків, далі прокрутка всередині. Заголовки колонок лишаються на місці. |

## E11-09 Блокування лінії

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-09-01 | P0 | Як `SEN` на `L-SMALL` → **Block lineage…**. | Alert Dialog «Block this lineage?»: «N tests will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content.», поле Reason з підказкою «Shown in the audit log. 8–500 characters.» і лічильником, чекбокс «I understand this blocks N tests». **Cancel** перший і з фокусом, **Block lineage** disabled. |
| E11-09-02 | P1 | Ввести причину 7 символів і поставити чекбокс; потім причину ≥ 8 без чекбокса. | Обидва рази **Block lineage** disabled. Під полем «Reason must be 8 to 500 characters.» після виходу з поля. |
| E11-09-03 | P1 | Esc / **Cancel**. | Діалог закривається без запиту. Фокус повертається на **Block lineage…**. |
| E11-09-04 | P0 | Валідна причина + чекбокс → **Block lineage**. | Кнопка «Blocking…» з `aria-busy`, поля заблоковані, Cancel disabled, Esc не закриває. Рівно один `blockLearningTestLineage`. |
| E11-09-05 | P0 | Дочекатись успіху E11-09-04. Записати Case ID як `CASE-1`. | Перегляд замінено квитанцією «Lineage blocked» (`role="status"`, фокус на квитанції): заголовок «Lineage blocked · N tests», великий **Case ID** з копіюванням і приміткою «Save this ID: it is the only way to resolve the case later.», «Affected tests», «Root lineage», «Scope revision». Кнопки **Resolve this case later…**, **Back to test review**, **Copy details**. Тост «Lineage blocked» / «N tests are no longer available to learners.». |
| E11-09-06 | P0 | Як A або гість в основному застосунку відкрити `T-SINGLE` і вправу з тієї ж лінії в `TOP-PUBLIC`. | Обидва недоступні учням (Restricted / недоступно). |
| E11-09-07 | P1 | **Copy details**; **Resolve this case later…**; **Back to test review**. | Буфер: заголовок і рядки квитанції. Друге: `/cases/resolve?caseId=<CASE-1>` з заповненим Case ID і без запиту. Третє: `/tests/<id>`. |
| E11-09-08 | P1 | Після квитанції перевірити `/audit` (як `ADM`). | Один «Lineage blocked». Після блокування не з’явився додатковий «Lineage block previewed». |
| E11-09-09 | P0 | `[2USER]` `SEN` відкрив діалог на `L-BIG` з причиною й чекбоксом. A додає копію й публікує. `SEN` → **Block lineage**. | Alert у діалозі «The lineage changed. Refresh the preview and confirm again.» / «Your reason is kept.» з **Refresh preview**. Після кліку діалог закривається, перегляд вантажиться з першої сторінки. Повторне **Block lineage…**: причина та сама, чекбокс знятий, N нове. |
| E11-09-10 | P0 | `[2TAB]` Дві вкладки `SEN` на одній лінії, обидві з відкритим діалогом. Заблокувати в першій, потім підтвердити в другій. | У другій: «Part of this lineage is already blocked. Continue in the existing moderation case.» / «A new block is not possible until that case is resolved.» з **Resolve a case…** і лише **Close**. |
| E11-09-11 | P1 | `[2USER]` `SEN` відкрив діалог. `ADM` знижує `SEN` до Moderator. `SEN` підтверджує. | «You no longer have permission to block lineages.» / «Your moderation access changed. Ask a platform administrator.» з лише **Close**. Далі спрацьовує E11-03 (банер, лінія закрита). |
| E11-09-12 | P2 | Самоблокування через діалог (лінія, що стала власною між переглядом і підтвердженням). | «Another staff member must handle this.» / «This lineage contains a test you wrote, or a case you opened covers it.». Форма лишається, діалог не закривається. Важко відтворити → `Blocked` з поясненням. |
| E11-09-13 | P1 | Як `MOD` (немає `canBlock`) на будь-якому тесті. | Немає ні **Preview lineage block**, ні маршруту лінії (E11-02-06). |

## E11-10 Закриття кейсу

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-10-01 | P0 | Як `SEN` відкрити **Resolve case**. | «Cases» / «Resolve case» з описом про зняття обмежень і 30 днів доказів. Поле **Case ID** (моноширинне) з підказкою «From a lineage block receipt or the audit log. Cases can’t be listed or searched.», Reason, кнопка **Resolve case…**. |
| E11-10-02 | P1 | **Resolve case…** з порожніми полями. | Під Case ID «ID must be 1 to 128 characters.», під Reason «Reason must be 8 to 500 characters.». Фокус на першому невалідному полі. Діалог не відкривається. |
| E11-10-03 | P0 | `/cases/resolve?caseId=<CASE-1>` (з квитанції). | Case ID заповнено, у Network жодного запиту `resolveLearningModerationCase`, поки не натиснуто кнопку. |
| E11-10-04 | P0 | Як `ADM`: `CASE-1` + валідна причина → **Resolve case…**. | Alert Dialog «Resolve this case?» / «All restrictions from this case will be lifted. Content blocked by other cases stays blocked.» і «Case `<ID>`». **Cancel** перший з фокусом. |
| E11-10-05 | P0 | Підтвердити **Resolve case**. | «Resolving…» з `aria-busy`, поля заблоковані. Квитанція (фокус, `role="status"`): «Case closed · N test and M topic restrictions lifted», Case ID з копіюванням, State «Closed» (зелений бейдж), «Closed at» (формат `15 Dec 2026, 10:42`, місцевий час), «Evidence kept until» (дата закриття + 30 днів), «Lifted» «N test · M topic restrictions», **Copy details**. Тосту немає. |
| E11-10-06 | P0 | Після E11-10-05 відкрити `T-SINGLE` в основному застосунку як гість. | Тест знову доступний. Бейдж «Restricted» у консолі зник. |
| E11-10-07 | P0 | Як `SEN` спробувати закрити власний `CASE-1` (до E11-10-05, або на новому кейсі `SEN`). | Alert у діалозі «You opened this case. Another staff member must resolve it.» з лише **Close**. Банера втрати доступу немає. |
| E11-10-08 | P1 | Як `ADM` заблокувати лінію `T-B-PUBLIC` (записати `CASE-2`). Як `SEN` закрити `CASE-2`. | «This case covers content you wrote. Another staff member must resolve it.» з лише **Close**. |
| E11-10-09 | P1 | Неіснуючий Case ID. | «No case with this ID.» / «Check the ID in the block receipt or the audit log.» з **Close**. |
| E11-10-10 | P1 | Повторно закрити вже закритий `CASE-1`. | «This case is already closed.» / «Its restrictions were lifted earlier.» з **Close**. |
| E11-10-11 | P1 | Закрити діалог з помилкою (**Close**). | Помилка зникає, форма зберігає Case ID і причину. |
| E11-10-12 | P2 | Case ID з пробілами по краях. | У діалозі «Case `<ID без пробілів>`», запит з обрізаним ID. |

## E11-11 Остаточне видалення

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-11-01 | P0 | Як `ADM` відкрити **Permanent deletion**. | «Cases» / «Permanent deletion» / «Platform administrators only. Content under an open case or still kept as evidence can’t be deleted.». Картка «Danger zone» з червоною рамкою: «Target» (**Test** / **Topic**), «Target ID» (плейсхолдер «Paste a test or topic ID», підказка «Or start from “Permanently delete” on a review page.»), Reason, «Type DELETE to confirm», текст «This permanently deletes the test and all learner attempts. This cannot be undone.». **Delete permanently** disabled. |
| E11-11-02 | P1 | Перемкнути **Topic**. | Текст змінюється на «… deletes the topic and all learner attempts …». |
| E11-11-03 | P0 | Валідна причина; у поле підтвердження ввести `delete`, `DELETE` з пробілом у кінці, `DELET`. | **Delete permanently** лишається disabled. Лише точне `DELETE` вмикає кнопку. |
| E11-11-04 | P1 | Порожній Target ID, усе інше валідне → **Delete permanently**. | «ID must be 1 to 128 characters.» під полем, фокус у ньому, діалог не відкривається. |
| E11-11-05 | P0 | З перегляду теми **Permanently delete topic** (E11-06-10). | `/deletion?kind=topic&targetId=<id>`: вибрано **Topic**, Target ID заповнено. Запиту немає. `?kind=foo` → вибрано **Test**. |
| E11-11-06 | P0 | `T-SINGLE` під відкритим кейсом (лінія заблокована, кейс не закрито) → підтвердити. | Діалог «Permanently delete this test?» з текстом і «Test `<ID>`», **Cancel** перший з фокусом. Після підтвердження: «This content is under moderation.» / «An open case or an active block covers it. Resolve the case first.» з **Resolve case…** (веде на `/cases/resolve`) і **Close**. |
| E11-11-07 | P0 | Той самий тест одразу після закриття кейсу (E11-10-05). | «This content is kept as evidence.» / «A case closed less than 30 days ago. Try again after the evidence period ends.» з **Close**. |
| E11-11-08 | P0 | `[DB]` Зсунути кейс на 31 день (розділ «Підготовка»), повторити видалення. | Успіх: «Deleting…» з `aria-busy`, потім квитанція (фокус): «Deleted 1 test and N attempts» (однина для 1), «Target» з бейджем «Test» і ID з копіюванням, «Deleted at», «Tests deleted», «Attempts deleted», **Copy details**. Тосту немає. |
| E11-11-09 | P0 | Після E11-11-08: тест в основному застосунку і в консолі. | В основному застосунку тест недоступний. У консолі «Not found or not reviewable». |
| E11-11-10 | P0 | Видалити тест-вправу, що є в поточній опублікованій версії `TOP-PUBLIC` (Test ID з акордеону). | «This test is part of a published topic.» / «It is an exercise in the current version of a live topic. Delete the topic or wait until the topic no longer uses it.» з **Close**. |
| E11-11-11 | P0 | Видалити власний `T-ADM`. | «You wrote this content. Another administrator must delete it.» з **Close**. Банера втрати доступу немає. |
| E11-11-12 | P1 | Неіснуючий Target ID. | «No test or topic with this ID.» з **Close**. |
| E11-11-13 | P1 | Видалити тему без кейсів (створити й опублікувати як A). | Квитанція «Deleted N tests and M attempts», «Tests deleted» «N (topic exercises)», бейдж «Topic». |
| E11-11-14 | P1 | Перевірити тіло запиту `purgeLearningContent` у Network. | Містить `targetKind`, обрізаний `targetId`, причину, константу підтвердження й `idempotencyKey`. Введене `DELETE` не надсилається. |
| E11-11-15 | P2 | Закрити діалог з помилкою. | Форма зберігає значення. |

## E11-12 Платформні ролі

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-12-01 | P0 | Як `ADM` відкрити **Platform roles**. | «Administration» / «Platform roles» з описом (ролі окремі від організаційних, імен і email немає). Кнопка **Assign role…**. Скелетон, потім таблиця «Platform role assignments»: User ID (повний, з копіюванням), Role (бейдж), Actions (**Change role…**, **Revoke…**). На рядку `ADM` бейдж «You». Колонки Revision немає. |
| E11-12-02 | P0 | **Assign role…** → User ID `SEN`, Role «Senior moderator», причина → підтвердити. Повторити для `MOD` з роллю за замовчуванням. | Діалог «Assign role»: User ID з підказкою «The ID of an existing account, up to 128 characters.», Role (за замовчуванням «Moderator»; порядок: Platform administrator, Senior moderator, Moderator), Reason, текст «Give **Senior moderator** to `<id…>`?». Кнопка **Assign role** → «Assigning…». Квитанція над таблицею (фокус) «Role assigned»: User ID, Role, Revision. Рядок з’являється в таблиці без перезавантаження списку (немає нового запиту `learningPlatformRoleAssignments`). |
| E11-12-03 | P1 | У діалозі вибрати «Platform administrator» для акаунта, що не адміністратор. | Попередження «Administrators can manage roles and permanently delete content.». |
| E11-12-04 | P0 | **Change role…** на рядку `MOD` → «Senior moderator» → підтвердити. Потім повернути Moderator. | Текст «Change `<id…>` from **Moderator** to **Senior moderator**?», кнопка **Change role** → «Changing…». Квитанція «Role changed», бейдж у рядку оновлено на місці. |
| E11-12-05 | P1 | Призначити `MOD` ту саму роль, що вже є (Assign з тим самим ID і роллю). | Нейтральна квитанція (іконка інформації) «No change: the user already has this role.» без Revision. |
| E11-12-06 | P0 | **Revoke…** на рядку `NOR`-подібного тестового акаунта з роллю (призначити й відкликати). | Destructive-діалог «Revoke role»: «Remove **Moderator** from `<id…>`? They keep their normal account.», **Cancel** перший. **Revoke role** → «Revoking…». Квитанція «Role revoked» з User ID, рядок зникає. Акаунт далі входить в основний застосунок. |
| E11-12-07 | P0 | Призначити роль неіснуючому ID (`does-not-exist-<prefix>`). | «No account with this ID.» / «Check the exact user ID.». |
| E11-12-08 | P0 | Єдиний адміністратор `ADM`: **Revoke…** на власному рядку. | Попередження «You will lose access to this console immediately.» / «This is your own role. Another administrator will have to give it back.», кнопка «Revoke my role». Після підтвердження: «The last platform administrator can’t be removed.» / «Assign another administrator first.». Роль лишається. |
| E11-12-09 | P1 | Єдиний адміністратор: **Change role…** на собі → Senior moderator. | Та сама помилка останнього адміністратора. |
| E11-12-10 | P0 | Призначити `ADM2` (тимчасово Platform administrator). Як `ADM2` відкликати власну роль («Revoke my role»). | Квитанція, далі консоль перечитує роль → `/denied` («Access denied»). Після кейсу `ADM` повертає `ADM2` роль Moderator (це `MOD`). |
| E11-12-11 | P1 | `ADM2` (адміністратор) змінює власну роль на Senior moderator. | Консоль перечитує роль: банер «Your moderation access changed…», `/roles` закрито, у бічній панелі набір Senior. |
| E11-12-12 | P0 | `[2TAB]` Дві вкладки `ADM` на `/roles`. У першій змінити роль `MOD`. У другій (без оновлення) змінити роль того ж рядка. | «This assignment changed. Reload the list and try again.» з **Reload**. **Reload** закриває діалог і завантажує список з першої сторінки з новою роллю. |
| E11-12-13 | P1 | Причина з табуляцією або переносом рядка (вставити текст з кількох рядків). | Запит проходить: у Network переноси й табуляції замінені одним пробілом, краї обрізані. |
| E11-12-14 | P2 | Відкрити **Assign role…**, ввести значення, **Cancel**, відкрити знову. Потім **Change role…** на іншому рядку. | Після Cancel значення збережені. Для нового рядка форма скинута. |
| E11-12-15 | P2 | > 50 призначень (якщо є). | **Load more** під таблицею. Інакше `N/A`. |
| E11-12-16 | P2 | `INVALID_PLATFORM_ROLE_CHANGE` / `INVALID_PLATFORM_ROLE_REVOCATION`. | «This role change isn’t allowed.». UI не дає надіслати невалідні дані, тож відтворити складно → `Blocked` (покрито unit-тестами). |
| E11-12-17 | P1 | **Copy user ID** у рядку. | Тост «Copied» / «User ID copied.». У рядку повний ID. |

## E11-13 Журнал аудиту

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-13-01 | P0 | Як `ADM` відкрити **Audit log**. | «Administration» / «Audit log» / «Newest first. Entries are kept for one year. There is no search or filter yet.». Скелетон, потім таблиця «Audit events»: When / Action / Actor / Target / Reason / Kept until. Найновіші зверху. |
| E11-13-02 | P0 | Знайти події з цього прогону. | Назви дій: «First administrator set up», «Role assigned», «Role changed», «Role unchanged», «Role revoked», «Test reviewed», «Topic reviewed», «Lineage block previewed», «Lineage blocked», «Case resolved», «Test permanently deleted», «Topic permanently deleted». |
| E11-13-03 | P1 | Колонка When. | Сьогодні: «11:05 · 4 minutes ago»; вчора: «Yesterday 16:20»; раніше: «3 Nov 2026». Підказка (`title`) — повна місцева дата й час. |
| E11-13-04 | P1 | Колонка Actor. | `user:<id>` → «User» + короткий ID (повний у підказці). Подія bootstrap → сірий «System (bootstrap)». |
| E11-13-05 | P0 | Колонка Target: подія тесту й теми. | Бейдж виду, короткий ID, кнопка копіювання («Copy test ID» → тост «Test ID copied.»). ID тесту/теми — посилання на `/tests/<id>` / `/topics/<id>`. |
| E11-13-06 | P1 | Колонка Reason. | Причини з дій. Системні значення сірим: «Public content review», «Public lineage preview». Порожня причина «—». |
| E11-13-07 | P1 | Колонка Kept until. | Дата події + 1 рік (місцева дата). |
| E11-13-08 | P0 | Подія «Case resolved» (ціль — кейс). | У рядку **Resolve case…** → `/cases/resolve?caseId=<ID>` з заповненим полем. Для «Lineage blocked» кнопки немає (API не повертає Case ID для цієї події). |
| E11-13-09 | P0 | Залишити сторінку відкритою, в іншій вкладці виконати дію, повернутись. | Нові записи з’являються лише після повторного відкриття сторінки (немає автооновлення). |
| E11-13-10 | P1 | > 50 подій → **Load more**. | Додаються старіші записи без дублів. Коли більше немає — кнопка зникає. |
| E11-13-11 | P1 | `[NET]` Offline при відкритті. Повернути мережу, **Retry**. | Картка «Couldn’t reach the server» з **Retry**. Після Retry — перша сторінка. |
| E11-13-12 | P1 | `[NET]` Offline на **Load more**. Повернути мережу, **Retry**. | Рядки лишаються, inline-alert з **Retry**, Retry вантажить той самий курсор. |
| E11-13-13 | P2 | Поле Reason містить `<img src=x onerror=alert(1)>` (з причини дії). | Показується як текст, alert не спрацьовує. |

## E11-14 Глобальні стани (`m20`)

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-14-01 | P1 | `[NET]` Slow 3G: відкрити `/tests/<id>`, `/topics/<id>`, `/tests/<id>/lineage`, `/roles`, `/audit`. | Перегляди — скелетон «review» (назва, бейджі, три блоки). Таблиці — скелетон «tables» (рядки × колонки). Кожен має прихований `role="status"` «Loading…». Без стрибків layout після завантаження. |
| E11-14-02 | P1 | Порівняти картки станів з артбордом `m20`: Access denied, Not found, самомодерація, мережева помилка. | Іконка в колі (замок / лупа / користувач / перекреслений Wi-Fi), заголовок, опис, дії по центру. Мережева помилка має `role="alert"`, решта — `role="status"`. Відмінності тексту від артборду перелічені в E11-19 і не є дефектами. |
| E11-14-03 | P1 | Тости (копіювання ID, блокування лінії, помилка виходу). | Тост з’являється над діалогами й не перекривається ними. Тема тосту відповідає світлій/темній темі. |
| E11-14-04 | P2 | Під час кожного P0-сценарію епіку — Console. | Немає неопрацьованих помилок (uncaught, Angular `NG0…`). Помилки `4xx` GraphQL, що мають стан в UI, допустимі. |

## E11-15 Теми й палітри

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-15-01 | P1 | Кнопка «Theme and palette» у шапці. | Меню з групами «Theme» (Light / Dark / System, за замовчуванням System) і «Palette» (Blue / Indigo / Teal, за замовчуванням Blue). Обраний пункт позначено. |
| E11-15-02 | P0 | Вибрати Dark і кожну палітру. Оновити сторінку. | Зміна миттєва, на `<html>` клас `dark` і `data-palette` (для Blue атрибута немає). Після оновлення вибір збережено (`localStorage` `am.theme`, `am.palette`), без спалаху світлої теми. |
| E11-15-03 | P1 | Кожен екран E11 у Blue / Indigo / Teal × light / dark (як `m01`–`m03`, `m11`, `m14`, `m16`). | Немає білих плям, невидимих рамок чи нечитабельного тексту. Бейджі (Restricted, Active, роль), банери, діалоги й квитанції читаються. |
| E11-15-04 | P1 | Контраст (Lighthouse / CSS Overview): `muted-foreground`, текст на `primary`, `success-foreground`, `warning-foreground`, destructive-кнопки. | WCAG AA 4.5:1 у всіх шести комбінаціях. Фіксувати порушення з екраном і комбінацією. |
| E11-15-05 | P2 | Тема на `/sign-in` і `/denied`. | На `/sign-in` є та сама кнопка теми. `/denied` використовує збережену тему. |
| E11-15-06 | P2 | Змінити тему в консолі, оновити основний застосунок. | Записати, чи тема спільна (це окремі ключі `localStorage` на різних портах). Спостереження, не дефект. |

## E11-16 Планшет 768 px (`m22`)

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-16-01 | P0 | Viewport 768×1024, будь-яка сторінка консолі. | Бічна панель прихована (off-canvas). Кнопка «Toggle sidebar» у шапці відкриває її як sheet з навігацією й футером акаунта. Немає горизонтального скролу сторінки. |
| E11-16-02 | P1 | У sheet натиснути пункт меню. | Перехід відбувається, sheet закривається. Esc і клік поза sheet теж закривають його. |
| E11-16-03 | P0 | `/tests/<id>/lineage`, `/roles`, `/audit` на 768 px. | Таблиці зберігають колонки й прокручуються вбік усередині картки. ID не переносяться. Кнопки **Load more**, **Block lineage…**, **Assign role…** видно й можна натиснути. |
| E11-16-04 | P1 | Find content, перегляди, форми Resolve case і Permanent deletion, усі діалоги на 768 px. | Поля на всю ширину, діалоги вміщаються, квитанції без обрізаного тексту. |
| E11-16-05 | P2 | На 1440 px згорнути бічну панель, оновити. Відкрити `(dashboard)` основного застосунку. | Стан консолі збережено (cookie `am_sidebar_state`). Бічна панель основного застосунку не змінилась. |

## E11-17 Клавіатура й доступність `[A11Y]`

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-17-01 | P0 | Пройти лише клавіатурою вхід, Find content → перегляд → лінію → блокування → квитанцію, закриття кейсу, видалення, ролі, аудит. | Усі дії доступні з клавіатури в логічному порядку. Фокус завжди видно (кільце 2 px з відступом, як `m02`). Немає пасток фокусу. |
| E11-17-02 | P0 | Кожен Alert Dialog (блокування, закриття кейсу, видалення, призначення/зміна/відкликання ролі). | Фокус на **Cancel**, Cancel перший. Tab циклічно в діалозі. Esc закриває (крім стану submitting). Діалог має `aria-modal` і назву. Після закриття фокус повертається на кнопку, що відкрила. Коли помилка прибирає кнопку з фокусом — фокус на кнопці підтвердження або **Close**. |
| E11-17-03 | P1 | Акордеон вправ теми: Tab, Enter / Space на заголовку; Tab до кнопок поруч. | Заголовок у `h3`, кнопка з `aria-expanded`. Enter / Space розгортають. **Copy test ID** і **Preview lineage block** працюють з клавіатури й не перемикають акордеон. |
| E11-17-04 | P1 | Вкладки теми стрілками. | Materials ↔ Exercises перемикаються, `aria-selected` змінюється. |
| E11-17-05 | P1 | Screen reader / Accessibility tree: квитанції, помилки, завантаження, банер доступу. | Квитанції `role="status"`, помилки діалогів і мережі `role="alert"`, «Loading…» оголошується, банер втрати доступу `role="alert"`. |
| E11-17-06 | P1 | Accessibility tree: кнопки-іконки й поля. | Мають імена: «Toggle sidebar», «Theme and palette», «Account menu», «Copy test ID», «Change role… `<id>`», «Revoke… `<id>`». Поля прив’язані до label, помилки під полем. |
| E11-17-07 | P1 | Віртуальні таблиці (лінія, ролі, аудит): Tab по кнопках рядків до кінця списку. | Таблиця з `role="table"` і прихованою назвою. `aria-rowcount` = рядки + 1 або `-1`, поки є наступна сторінка. Фокус не губиться при прокрутці, рядки під фокусом прокручуються у видиму область. |
| E11-17-08 | P2 | Lighthouse → Accessibility на `/sign-in`, `/`, `/tests/<id>`, `/topics/<id>`, `/roles`, `/audit`. | Оцінка ≥ 90. Записати порушення «serious» і вище. |
| E11-17-09 | P2 | `prefers-reduced-motion: reduce` + посилання на вправу (E11-06-08). | Прокрутка до вправи без анімації, спінери без обертання або сповільнені. |
| E11-17-10 | P2 | Ієрархія заголовків. | Один `h1` на сторінці (крім `/denied`, де заголовок картки `h2`), без пропусків рівнів. Записати відхилення. |

## E11-18 Ідемпотентний повтор `[NET]`

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-18-01 | P0 | Блокування: заповнити діалог, Offline, **Block lineage**. | Alert у діалозі «The request did not finish.» / «Check your connection and retry. Retrying is safe: the block will not be applied twice.» з **Retry**. Форма лишається. |
| E11-18-02 | P0 | Продовження E11-18-01: Online → **Retry**. | Успішна квитанція. У Network `idempotencyKey` в запиті Retry такий самий, як у першому (невдалому) запиті. Створено один кейс (один «Lineage blocked» в аудиті). |
| E11-18-03 | P0 | Закриття кейсу: Offline → підтвердити → «Couldn’t reach the server» / «Retrying is safe: nothing is applied twice.» → Online → **Retry**. | Той самий `idempotencyKey`, одна квитанція, один «Case resolved». |
| E11-18-04 | P0 | Видалення: те саме, що E11-18-03. | Той самий ключ, одна квитанція, один «Test permanently deleted». |
| E11-18-05 | P0 | Ролі: Assign / Change / Revoke з Offline і **Retry**. | Те саме: той самий ключ, одна квитанція, один запис аудиту. |
| E11-18-06 | P1 | Після мережевої помилки **Cancel**, відкрити діалог знову з тими самими значеннями, підтвердити (Online). | `idempotencyKey` той самий, що в невдалому запиті. |
| E11-18-07 | P1 | Після мережевої помилки змінити причину (або Case ID / Target ID / роль), підтвердити. | Новий `idempotencyKey`. |
| E11-18-08 | P1 | Після успішної квитанції виконати ще одну дію того ж типу. | Новий `idempotencyKey`. |
| E11-18-09 | P0 | Двічі швидко натиснути кнопку підтвердження в кожному діалозі (або Enter двічі). | Рівно один мутаційний запит на дію. Під час запиту кнопка `aria-busy` / `aria-disabled`. |
| E11-18-10 | P2 | Slow 3G: підтвердити блокування й одразу натиснути Esc / Cancel. | Діалог не закривається, поки триває запит. Після відповіді — квитанція або помилка. |

## E11-19 Відомі розбіжності з артбордами (не дефекти цього прогону)

Кейси вище написані за реалізацією. Якщо поведінка збігається з описаною тут, ставити `Pass` і записати спостереження без дефекту.

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E11-19-01 | P2 | «Not found or not reviewable» на перегляді тесту чи теми. | Опис «Only published tests and topics can be reviewed.». Артборд `m20` і таблиця помилок дизайну мають «Only published content can be reviewed.» (цей текст лишився на сторінці лінії). |
| E11-19-02 | P2 | Самомодерація на перегляді (E11-05-09). | «You can’t review this content» / «Another staff member must handle this.» з **Back to Find content**, як у таблиці помилок дизайну. Картка `m20` («Another staff member must handle this» / «You wrote this content or opened this case…» з **Back**) інша. На сторінці лінії свій текст (E11-08-09). |
| E11-19-03 | P2 | `/denied`. | Дві кнопки: **Back to Dash Stack** і **Sign out** (як у тексті дизайну). На артборді `m20` лише перша. |
| E11-19-04 | P2 | Тости після блокування, закриття кейсу й зміни ролі. | Блокування: «Lineage blocked» / «N tests are no longer available to learners.» (`m20`: «Case ID copied to the clipboard.»). Закриття кейсу й зміна ролі показують лише квитанцію, без тостів «Case resolved» і «Role changed» з `m20`. |
| E11-19-05 | P2 | Рядок «Lineage blocked» у журналі аудиту. | Без **Resolve case…** (на `m19` кнопка є): API не повертає Case ID для цієї події. |
