# E08 — Learning: створення та редагування тем

**Мета:** автор створює тему з матеріалами (текст, форматування, зображення) і вправами. Вправи — незалежні копії тестів. Автор публікує тему однією дією, керує видимістю, видаляє й відновлює вправи, видаляє тему з вибором долі вправ.
**Маршрути:** `/learning/topics/new`, `/learning/topics/<id>/edit`, `/learning/tests/<testId>/edit` для вправи (редактор тесту в контексті теми).
**Фікстури, що потрібні:** `T-SINGLE`, `T-MIXED` (A, Public), `T-DRAFT` (A, чернетка), публічний тест Користувача B (`T-B-PUBLIC`: створити як B за E05-04, Public), приватний тест B (`T-B-PRIVATE`).
**Фікстура, яку створює епік:** `TOP-PUBLIC`.
**Джерела правил:** FR-LEARN-003, -004, -006, -007, -008. Ліміти: 50 вправ на тему, 100000 символів матеріалів, 50 зображень у матеріалах, зображення ≤ 5 MiB (JPEG/PNG/WebP), ≤ 4096 px на сторону і ≤ 16 Мп.

---

## E08-01 Створення теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-01-01 | P0 | `[GUEST]` Відкрити `/learning/topics/new`. | Auth-gate «Create a Learning topic» / «Sign in with a registered account to create and publish topics.» з **Sign in**. |
| E08-01-02 | P0 | Як A: **Create topic**. | Під час дії «Opening topic…». Тост «Topic created.» Перехід на `/learning/topics/<id>/edit` з заголовком «Edit topic». |
| E08-01-03 | P1 | Двічі швидко натиснути **Create topic**. | Створено одну тему. |
| E08-01-04 | P1 | `[NET]` Offline. | Тост «Could not create the topic.» |

## E08-02 Метадані та збереження

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-02-01 | P0 | У «Topic details»: Title `<prefix> TOP-PUBLIC`, Description, English level («Not specified» → B1). **Save draft**. | Тост «Topic draft saved.» Після reload значення збережені. |
| E08-02-02 | P1 | Title 200 / 201, Description 2000 / 2001. | Межові значення приймаються. Перевищення блокує публікацію з поясненням. |
| E08-02-03 | P0 | Незбережені зміни + перехід на іншу сторінку застосунку / reload. | «Leave without saving? Unsaved topic changes in this tab will be lost.» або нативне попередження. |
| E08-02-04 | P1 | `[NET]` Save draft в Offline. | Тост помилки, зміни не втрачено. |
| E08-02-05 | P1 | Невалідний вміст (наприклад, порожній обов’язковий блок або понад ліміт). | Тост «The topic draft contains invalid content. Review the fields and try again.» |

## E08-03 Матеріали

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-03-01 | P0 | Порожній редактор матеріалів. | «No material blocks yet. Add a heading, paragraph, list, or quote.» |
| E08-03-02 | P0 | **Add heading** (обрати «Heading level»), **Add paragraph**, **Add bulleted list**, **Add numbered list**, **Add quote**. Заповнити. Save draft, оновити. | Усі блоки збережено в правильному порядку з правильним рівнем заголовка. |
| E08-03-03 | P1 | У абзаці: bold, italic, underline, посилання (Link URL `https://example.com`), Line break. | Збережено. У перегляді теми (E09) відображено правильно. Посилання відкривається в новій вкладці з `noopener`. |
| E08-03-04 | P0 | Посилання `javascript:alert(1)` і `data:…`. | Відхилено. Нічого не виконується. |
| E08-03-05 | P1 | Список: **Add list item**, «Remove list item», «Add list text». Цитата: «Add quote paragraph», «Remove quote paragraph». | Структура зберігається після reload. |
| E08-03-06 | P1 | Кнопки-іконки блоку: «Move material block N up» / «Move material block N down» (стрілки), «Remove material block N» (×). | Порядок і видалення збережено після Save draft. Після переміщення фокус лишається на кнопці переміщеного блоку. |
| E08-03-07 | P1 | Вставка з буфера HTML зі стилями та скриптом. | Тост «Some pasted formatting was removed. Text and supported formatting were kept.» Скрипт не виконується. |
| E08-03-08 | P2 | Матеріали понад 100000 символів. | Збереження або публікація відхилені з поясненням, без мовчазного обрізання. |

## E08-04 Зображення в матеріалах

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-04-01 | P0 | **Add image** → вибрати PNG < 5 MiB. Додати «Image caption». Save draft. | «Uploading image…», потім превʼю. Після reload зображення й підпис на місці. |
| E08-04-02 | P1 | JPEG і WebP. | Приймаються. |
| E08-04-03 | P1 | GIF, SVG, PDF, `.txt`, перейменований у `.png`. | «Choose a JPEG, PNG, or WebP image.» або відмова сервера (перевіряється вміст файлу, не лише розширення). |
| E08-04-04 | P1 | Файл > 5 MiB; файл 0 байт. | «The image must be between 1 byte and 5 MiB.» |
| E08-04-05 | P2 | PNG 5000×100 px (> 4096 на сторону) і 4100×4100 (> 16 Мп). | Відхилено з поясненням. |
| E08-04-06 | P1 | «Replace image» на наявному блоці зображення. | Зображення замінено, підпис збережено. |
| E08-04-07 | P1 | `[NET]` Завантаження в Offline. | «The image could not be uploaded. Retry when the connection is restored.» |
| E08-04-08 | P0 | Скопіювати URL зображення з приватної чернетки (Network/DevTools) і відкрити його гостем. | Доступ відмовлено (немає публічного обходу сховища, AC-15). |
| E08-04-09 | P2 | Додати 50 зображень, спробувати 51-е. | «Image limit reached. Remove an image before adding another.» |

## E08-05 Додавання вправ (копіювання)

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-05-01 | P0 | **Add exercise** → діалог «Add an exercise» («Choose one of your drafts or published tests, or reuse a public test.»). | Список джерел: власні тести A (чернетки й опубліковані) і публічні тести інших (`T-B-PUBLIC`). `T-B-PRIVATE` відсутній. |
| E08-05-02 | P0 | Пошук «Search tests» (Title or description), фільтр «English level», «Sort by». | Список фільтрується. Без результатів: «No tests match these filters». |
| E08-05-03 | P0 | Для `T-MIXED` (власний опублікований) вибрати **Published version** → **Copy to topic**. | «Copying exercise…» → тост «Exercise copied to this topic.» Вправа в списку «Exercises» теми. |
| E08-05-04 | P0 | Для власного тесту з неопублікованими змінами вибрати **Current draft** → **Copy to topic**. | Копія містить вміст чернетки, включно з неповним. |
| E08-05-05 | P0 | Для `T-B-PUBLIC` (чужий): доступна лише **Public test** / опублікована версія. | Копіюється опублікована версія. Варіанта з чернеткою B немає. |
| E08-05-06 | P1 | Копіювати `T-DRAFT` (неповний). | Копію додано. Тема не публікується, доки копія невалідна. |
| E08-05-07 | P0 | Після копіювання змінити оригінал `T-MIXED` і опублікувати. Відкрити копію в темі. | Копія не змінилась (незалежна копія). |
| E08-05-08 | P1 | `[NET]` Обірвати відповідь на копіювання. | Повідомлення «The previous copy did not receive a response. Retry the same operation…» і кнопка «Retry pending copy». Повтор не створює дубль. |
| E08-05-09 | P1 | `[2USER]` B змінює й публікує `T-B-PUBLIC`, поки A має відкритий діалог зі старою ревізією, і A копіює. | Помилка «Selected test version changed; reload before copying» або копія поточної версії. Записати фактичну поведінку. |
| E08-05-10 | P2 | Пагінація в діалозі («Test pages», «Go to last page»). | Працює. Порожня сторінка: «No tests on this page» / «Go to the previous page or change the filters.» |
| E08-05-11 | P2 | 50 вправ у темі, спробувати 51-у. | Відхилено з поясненням ліміту. |
| E08-05-12 | P1 | Помилка завантаження списку (`[NET]`). | «Could not load tests» / «Tests could not be loaded. Try again.» |

## E08-06 Керування вправами

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-06-01 | P0 | Кнопки-стрілки вправ «Move <назва вправи> up» / «Move <назва вправи> down». Save draft. | Порядок збережено. |
| E08-06-02 | P0 | «Edit exercise» на вправі. | Відкривається редактор тесту в контексті теми: «This exercise belongs to a topic…», є «Back to topic», немає окремої публікації. |
| E08-06-03 | P0 | Змінити питання у вправі, Save draft у редакторі вправи. Не публікувати тему. Відкрити тему гостем. | Гість бачить стару опубліковану версію вправи. |
| E08-06-04 | P0 | **Remove from draft** для ніколи не опублікованої вправи. | Вибір: «Keep this exercise as a private test?» (**Keep private**) або «Delete this exercise copy?» (**Delete copy**). Обидва описують, що джерело й інші копії не зміняться. |
| E08-06-05 | P0 | Вибрати **Keep private**. | Тост «Exercise removed from the topic and kept as a private test.» Вправа є в `/learning/tests/mine` як Private. |
| E08-06-06 | P0 | Вибрати **Delete copy** (для іншої неопублікованої вправи). | Тост «Exercise removed from the topic and deleted.» У My tests її немає. Джерело не змінилось. |
| E08-06-07 | P0 | **Remove from draft** для вже опублікованої вправи. | Діалог «Remove exercise from the draft?» / «The current published topic keeps showing this exercise…». Тост «Exercise removed from the draft. It stays published until you publish the topic.» Статус «Pending removal». |
| E08-06-08 | P0 | Після E08-06-07 гість відкриває тему. | Вправа ще доступна (AC-02). |
| E08-06-09 | P0 | **Restore to draft** для вправи «Pending removal». | Тост «Exercise restored to the topic draft.» Статус знято. |
| E08-06-10 | P0 | Знову видалити, опублікувати тему. | Вправа зникає для відвідувачів. Копія стає приватним окремим тестом A (є в My tests). |
| E08-06-11 | P1 | `[2TAB]` Змінити список вправ в одній вкладці, потім видалити вправу в іншій. | «The exercise list changed elsewhere. Your topic edits are still here; load the latest draft to reconcile.» |
| E08-06-12 | P1 | `[NET]` Обрив під час видалення / відновлення. | «Retry removal» / «Retry restore». Повтор без дублів. |

## E08-07 Публікація теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-07-01 | P0 | Зберегти тему з матеріалами, зображенням і 2 валідними вправами. У секції «Publish topic» натиснути **Publish saved version** → діалог «Publish topic» / «Publish the saved topic materials and exercise order?» → Continue. | «Publishing…» → тост «Topic version published.» |
| E08-07-02 | P0 | Незбережені зміни. | Публікація недоступна до Save draft. |
| E08-07-03 | P0 | Тема містить одну невалідну вправу. | Публікацію всієї теми відхилено. Повідомлення вказує на проблему. Відвідувачі бачать попередню публікацію повністю. |
| E08-07-04 | P0 | Змінити порядок вправ і матеріали, зберегти, опублікувати. | Відвідувач бачить усі зміни разом (одна публікація). |
| E08-07-05 | P1 | `[NET]` Обрив під час публікації. | «Retry publish». Повтор не створює дубль. Попередження при виході: «Leaving now will discard the publication ticket needed to retry safely.» |
| E08-07-06 | P1 | Дві вкладки: одна зберігає чернетку, друга публікує стару ревізію. | Конфлікт або одна узгоджена ревізія (AC-06). |

## E08-08 Видимість теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-08-01 | P0 | «Set visibility» → **Public** → «Change topic visibility» / **Change visibility**. | Тост «Visibility changed to public.» Тема в каталозі. Це `TOP-PUBLIC`. |
| E08-08-02 | P0 | Unlisted. | Немає в каталозі, гість відкриває за посиланням. |
| E08-08-03 | P0 | Private. | Гість і B: «Topic unavailable». |
| E08-08-04 | P1 | Ніколи не опублікована тема → Public. | Тема не стає доступною, доки не опублікована. |
| E08-08-05 | P1 | У вправи теми немає окремого вибору видимості. | У редакторі вправи немає «Set visibility». |

## E08-09 Видалення теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-09-01 | P0 | Створити тему з 3 вправами: опублікована, лише в чернетці, «Pending removal». **Delete topic…** | Діалог «Delete this topic?» з кількістю вправ, яких це стосується (усі 3). Варіанти «Keep exercises private in my library» (за замовчуванням) і «Delete the topic exercises too». Текст, що оригінали й незалежні копії інших користувачів не зміняться. |
| E08-09-02 | P0 | Вибрати Keep → **Delete topic**. | Тема зникла з My topics і каталогу. Її URL недоступний. Усі 3 вправи є в My tests як Private. |
| E08-09-03 | P0 | Нова тема з 2 вправами → Delete → «Delete the topic exercises too». | Тема й вправи зникли. Оригінальні тести-джерела не змінились. |
| E08-09-04 | P0 | Копія вправи, яку зробив B з теми A (якщо можливо) або тест B, скопійований у тему A. | Після видалення теми A тест B не змінився. |
| E08-09-05 | P1 | Cancel у діалозі. | Нічого не змінилось. |
| E08-09-06 | P1 | Незбережені зміни в редакторі під час видалення. | Попередження «Unsaved changes to this topic will be discarded.» |

## E08-10 Доступ до редактора теми

| ID | P | Кроки | Очікуваний результат |
|---|---|---|---|
| E08-10-01 | P0 | Як B відкрити `/learning/topics/<TOP-PUBLIC>/edit`. | «Draft unavailable» / «… not found» (або «Sign in to edit this topic» для гостя). Існування чернетки не розкривається, вмісту не видно (перевірити Network). |
| E08-10-02 | P0 | `[GUEST]` Той самий URL. | Auth-gate з **Sign in**. |
| E08-10-03 | P1 | Неіснуючий topicId. | «Topic draft unavailable» без стеку. |
| E08-10-04 | P1 | `[2TAB]` Конфлікт чернетки теми (як E05-13). | Банер «This draft changed elsewhere», «Load latest topic draft» з підтвердженням «Load the latest saved topic draft and discard the edits in this tab?» |
| E08-10-05 | P2 | Втрата доступу під час редагування (наприклад, сесію відкликано). | «Draft access unavailable» з кнопкою «Check access and reload» («Checking access…»). |
