ок# Карта логіки фронтенду (для дизайн-системи)

Мета документа: описати, які сторінки є, яка в них логіка, які поля форм і правила валідації, щоб дизайн можна було змінювати **без зміни логіки**.

**Що входить:** `(auth)`, `(user)/user/settings`, `(vocab)` (каталог, мої колоди, колода, вивчання), `learning/*`, кореневий layout і спільні UI-компоненти.
**Що виключено:** `(dashboard)` (старий кабінет з organizations, tasks, calendar, labels) і `(marketing)` (лендінг).

---

## 0. Як читати цей документ

- Стек: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), `react-hook-form` + Zod, `nuqs` (параметри URL), `lucide-react` (іконки), `sonner` (тости).
- Архітектура: Feature-Sliced Design: `app → views → widgets → features → entities → shared`.
- **Розділення, яке важливо для дизайну:**
  - `ui/` — розмітка й стилі. **Тут можна міняти дизайн.**
  - `model/`, `api/`, `server.ts`, `*.action.ts`, `*.schema.ts`, `*.store.ts`, `use-*.ts` — логіка. **Не чіпати.**
  - `page.tsx` — лише підключає компоненти з `views/`.
- Тексти кнопок, заголовків, placeholder і aria-label зараз захардкоджені англійською у JSX. Це теж частина UI.

---

## 1. Кореневі налаштування

**Файли:** `src/app/layout.tsx`, `src/shared/styles/theme.css`, `src/shared/styles/index.css`

- Шрифт: `Inter` (латиниця + latin-ext), `<html lang='en'>`.
- Провайдери: `QueryProvider` → `NuqsAdapter` → `ThemeProvider` (light / dark / system) → `DirectionProvider` (підтримка RTL) → `AuthSessionSync`.
- `Toaster` від sonner, тост висить **5 с**.
- Метадані: `title: 'DashStack'`. **Увага:** в auth-layout бренд «Dash Stack», у vocab-layout «Dash English». Два різні бренди, вирішити на рівні дизайну.
- Токени кольору (oklch) у `theme.css`, радіус `--radius: 0.625rem`:
  - `primary` `#4880FF` (синій акцент), `primary-foreground` білий
  - `secondary` / `muted` / `accent` `#F5F6FA`
  - `muted-foreground` `#B3B3B3`
  - `destructive` `#ef3826`
  - `success` `#00B69B`, `warning` `#FFD56D`, `info` `#5A8CFF`
  - `border` / `input` `#E0E0E0`, `ring` `#4880FF`
  - Графіки: `chart-1..5` (синій, жовтий, бірюзовий, фіолетовий, помаранчевий)
  - Блок `.dark` перевизначає ті самі токени.
  - Блок `sidebar-*` бере значення з основних токенів.
- Кнопка (`shared/ui/core/button.tsx`): варіанти `default`, `outline`, `ghost`, `link`, `destructive`, `secondary`; розміри `default` (h-9), `icon` (size-9) та інші. Є `asChild`.

---

## 2. Спільні компоненти (`src/shared/ui`)

**Базові (shadcn, `core/`):** accordion, alert, alert-dialog, avatar, badge, button, calendar, card, checkbox, collapsible, command, dialog, dropdown-menu, form (RHF-обгортка: `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormMessage`), input, input-otp, label, popover, radio-group, scroll-area, select, separator, sheet, sidebar, skeleton, sonner, switch, table, tabs, textarea, tooltip, url-tabs-nav.

**Спільні за змістом:**
- `password-input` — поле пароля з кнопкою показати/сховати.
- `search-input`, `search` — пошук.
- `pagination-bar`, `pagination-controls` — пагінація.
- `data-table/` — таблиця з toolbar, фільтрами (faceted, date, date-range), сортуванням, пагінацією, bulk-actions, view-options.
- `form-fields/` — `form-file-upload`, `form-image-upload`.
- `file-upload`, `image-upload`, `avatar-upload` — завантаження файлів і зображень (аватар).
- `date-picker`, `date-range-filter`, `faceted-filter`.
- `label-badge` — мітка кольору.
- `kanban` — дошка.
- `gradient-heading` — заголовок з градієнтом.
- `reveal` — анімація появи.
- `sidebar-nav` — бічна навігація (для settings).
- `theme-switch` — перемикач теми.
- `url-confirm-dialog` — діалог підтвердження переходу за зовнішнім посиланням.
- `config-drawer` — панель налаштувань.
- `skip-to-main` — посилання «перейти до контенту».

**Стани (`feedback/`, `error-state/`):**
- `empty-state` — порожній стан.
- `widget-error-state`, `PageErrorHandler` (`error-state`) — стан помилки; у вже готовому вигляді повертає контейнер або без.
- Скелетони: майже кожна фіча має свій `*-skeleton.tsx`.

**Іконки:** `lucide-react` + власні `shared/ui/icons/` (логотип `LogoIcon`, іконки тем, макетів сайдбару, `check-icon`).

---

## 3. Правила навігації та доступу

**Файл:** `src/shared/config/route-access.ts`, `src/shared/config/constants/routes.ts`

- Усі маршрути збираються в `ROUTES` (`shared/config`). Не хардкодити URL.
- **Захищені** (потрібен вхід): `/user/settings/*`, `/vocab/settings`, `/organizations`, `/accept-invite`, `/create-organization`, `/learning/results`, `/learning/tests/new`, `/vocab/decks/new`, `/vocab/decks/*/edit`, `/learning/tests/*/edit`.
- **Auth-сторінки** (вхід заборонено для залогіненого): `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`.
- `/session-unavailable` — окрема сторінка для випадку, коли сесія недоступна.
- Створення колоди **не є окремою сторінкою**: `ROUTES.vocabDeckNew` існує, але створення відкривається як діалог через query `?create-deck=true`.

---

## 4. Auth (`(auth)`)

**Layout (`(auth)/layout.tsx`):** центрована картка шириною 480 px на `sm+`, на мобільному на всю ширину. Зверху логотип `LogoIcon` + заголовок `Dash Stack` (h1, text-xl).

### 4.1. `/sign-in`
Компонент `SignInForm` (`features/auth/ui/sign-in-form.tsx`), сітка `grid gap-3`.
- **Email** — `Input`, placeholder `name@example.com`. Помилка: «Please enter your email» або стандартна помилка Zod.
- **Password** — `PasswordInput`, placeholder `********`. Посилання «Forgot password?» позиціонується абсолютно справа над полем (`absolute inset-e-0 -top-0.5`).
- Кнопка «Sign in» з іконкою `LogIn`. Під час відправки іконка змінюється на `Loader2` (спінер), кнопка disabled.
- Блок OAuth (`OAuthButtons`): роздільник «Or continue with», дві кнопки в `grid-cols-2`: **Google** (з вбудованим SVG-логотипом) і **GitHub** (`Github`).
- Пароль: мін. 8 символів, макс. 72 байти UTF-8 (`passwordSchema`).
- Є `redirectTo` (повернення після входу).

### 4.2. `/sign-up`
Компонент `SignUpForm`.
- Поля: **Email**, **Password**, **Confirm Password**. Підказок немає.
- Помилки: «Passwords don't match.» (на `confirmPassword`), пароль як у sign-in.
- Кнопка «Create Account» (іконка `UserPlus`) + ті самі OAuth-кнопки.
- **Стан успіху** (замість форми): емодзі 📧 (`text-4xl`), заголовок «Check your email», текст про посилання, кнопки «Request another link» (outline) і «Back to Sign In» (outline, `asChild` з Link).

### 4.3. `/forgot-password`
- Одне поле **Email** (`forgotPasswordSchema`). Порожнє значення → «Please enter your email».

### 4.4. `/reset-password` (з токеном)
- **Password** і **Confirm Password** (збіг перевіряється, помилка «Passwords don't match»).
- Кнопка «Reset Password».
- **Стан успіху:** заголовок «Password Reset Complete».

### 4.5. `/verify-email`, `/oauth/callback`
- `VerifyEmailCard` і `OAuthCallbackCard` — картки статусу без полів: завантаження, успіх або помилка з токеном. Повідомлення стану помилки йдуть через `ApiError`.

### 4.6. `/accept-invite`
- Запрошення до організації (на дизайн тут тільки картка статусу; organizations виключено з опису).

---

## 5. Налаштування користувача (`/user/settings/*`)

**Layout (`(user)/user/settings/layout.tsx`):**
- Шапка `VocabularyHeader`.
- `main` з `max-w-7xl`, `py-6`. Заголовок «Settings» (h1, `text-2xl md:text-3xl`).
- Ліворуч бічна навігація (`SidebarNav`) з 6 пунктами з іконками (lucide, розмір 18):
  1. Active sessions (`/sessions`) — Monitor
  2. Connected accounts (`/accounts`) — Link2
  3. Profile (`/user/settings`) — UserCog
  4. Appearance (`/appearance`) — Palette
  5. Notifications (`/notifications`) — Bell
  6. Display (`/display`) — Monitor

Кожна сторінка має секцію `views/settings/ui/settings-section.tsx`.

### 5.1. Profile (`/user/settings`) — `UpdateProfileForm`
Файли: `features/update-profile/ui/update-profile-form.tsx`, `profile-form-elements.tsx`, `profile-form-skeleton.tsx`.
- **Аватар** — `avatar-upload`: файл ≤ 5 МБ, тільки `image/*`. Або збережений ключ, або «none».
- **First name** — 2–30 символів.
- **Last name** — 2–30 символів.
- **Bio** — textarea, максимум 160 символів.
- **Date of birth** — `date-picker`, необов’язкове.
- **URLs** — динамічний список полів (кнопка «додати» і видалити), кожне має бути валідним URL («Please enter a valid URL.»).
- Кнопка збереження.

### 5.2. Appearance (`/appearance`) — `AppearanceForm`
- **Theme** — `RadioGroup` з трьома картками-превʼю: **Light**, **Dark**, **System**. Радіо приховане (`sr-only`), картка — це `label`. Значення: `light | dark | system`.
- Опис: «Select the theme for the dashboard.»

### 5.3. Display (`/display`) — `DisplayForm`
- Чекбокси пунктів сайдбару (`items`): «Select the items you want to display in the sidebar.» **Мінімум один** має бути вибраний.

### 5.4. Notifications (`/notifications`) — `NotificationsForm`
- **Тип** — `RadioGroup`: `ALL`, `MENTIONS`, `NONE`.
- **Switches** (окремі рядки): Communication emails, Social emails, Marketing emails, Security emails; окремий перемикач «Use different settings for my mobile devices» (поле `mobile`) з посиланням на мобільні налаштування.

### 5.5. Sessions (`/sessions`) — `ActiveSessions`
- Список активних сесій (елементи `active-session-item`).
- Кнопка «відкликати» відкриває `revoke-session-dialog` (AlertDialog з підтвердженням).
- Є skeleton (`active-sessions-skeleton`).

### 5.6. Connected accounts (`/accounts`) — `ConnectedAccounts`
- Список підключених OAuth-акаунтів (елементи `connected-account-item`). Є skeleton і стан результату.

---

## 6. Vocabulary / SRS (`(vocab)`)

**Layout (`(vocab)/layout.tsx`):** `bg-background min-h-svh`, `VocabularyHeader`.
- **Шапка:** навігація `aria-label='Vocabulary navigation'`: **Catalog** (`/vocab/catalog`), **My decks** (`/vocab/decks`), **Create deck** (`/vocab/decks?create-deck=true`). Праворуч: `ThemeSwitch`, меню користувача (аватар + ім’я, `aria-label='User menu: …'`), якщо не залогінений — посилання **Sign in**.
- **Мобільна версія:** кнопка «Open menu» → `Sheet` з заголовком «Vocabulary» і тими ж пунктами.
- Метадані: `Vocabulary | Dash English`.

### 6.1. Catalog (`/vocab/catalog`)
Компоненти: `widgets/deck-catalog` (`catalog-hero`, `catalog-grid`, `catalog-pagination`, `public-deck-catalog`).
- **Hero:** підзаголовок «Curated Spaced Repetition Catalog».
- **Фільтри** (`PublicDeckFiltersSchema`): пошук `q`, **level** (A1–C2), **language**, **tags** (список), пагінація `page`/`perPage`.
- Сітка карток колод (`catalog-grid`).

### 6.2. My decks (`/vocab/decks`)
Компоненти: `widgets/deck-list` (`my-decks-hero`, `my-decks-filters`, `my-decks-grid`, `my-decks-list`, `my-deck-card-actions`).
- **Таби статусу:** `ALL`, `PUBLISHED`, `DRAFT`, `ARCHIVED` (сітка 4 колонки, `text-xs`).
- **Пошук:** placeholder «Filter your decks...».
- Дії на картці колоди: редагувати, опублікувати/зняти з публікації, архівувати/відновити, видалити (з підтвердженням), форкнути (fork).
- Порожній стан з `EmptyState`.

### 6.3. Create deck (діалог `?create-deck=true`) — `useCreateDeckForm`
- **Title** — 1–100 символів, обов’язкове.
- **Description** — необов’язкове, до 2000.
- **Language** — поле мови (за замовчуванням `en`).
- **Level** — `Select` A1, A2, B1 (за замовчуванням), B2, C1, C2.
- **Visibility** — `Select`: PRIVATE (за замовчуванням), PUBLIC, UNLISTED.
- **Tags** — масив (додавання через Enter).
- Після успіху: тост «Deck created successfully!» і перехід на редактор колоди.

### 6.4. Колода: перегляд (`/vocab/decks/[id]`) — `widgets/deck-board`
- **Заголовок колоди** (`deck-board-header`): назва, мітки рівня (`DeckLevelBadge`), статус (`DeckStatusBadge`: draft/published/archived), кнопка «Copy link» (`copy-deck-link-button`), дії власника.
- **Список карток** (`deck-card-list`): рядки (`deck-card-row`) з терміном і визначенням; стани skeleton, load-state, порожній.
- **Перегляд картки** (`deck-card-preview`): картка-флешка з обома сторонами (`deck-card-face`), контроли вперед/назад.
- **Панель практики** (`deck-practice-panel`):
  - заголовок (`deck-practice-header`);
  - фільтри (`deck-practice-filters`, `aria-label='Study filters'`): чекбокс **Due only** (з лічильником due) і **Starred only** (з лічильником зірочок). Кожен — у рамці-`label` з лічильником справа;
  - лічильник вибраних карток: «N card(s) selected» (`deck-practice-actions`). Якщо нічого не вибрано, кнопки режимів disabled;
  - кнопки режимів: **Flashcards** (з іконкою `BookOpen`), **Learn** (`secondary`, з іконкою `Check`), **Match** (`outline`). Якщо вибрано менше 6 карток, Match disabled з текстом «Match requires 6 cards». Режиму **Test** у панелі немає: `StudyMode.TEST` є лише в схемі, UI для нього не знайдено.

### 6.5. Редактор колоди (`/vocab/decks/[id]/edit`) — `widgets/deck-editor`
- **Header:** «My Decks» (ghost, з іконкою назад), бейджі рівня і статусу, кнопки **View Deck**, **Publish** / **Unpublish**, дія збереження.
- **Metadata** (`deck-metadata-form`): **Title** (placeholder `e.g. Oxford 3000 Core Vocabulary`), **Description** (placeholder `Provide context or summary for this deck...`), **Level** (`Select`, placeholder «Select level»), **Visibility** (`Select`, placeholder «Select visibility»), **Tags** (Input + Enter).
- **Flashcards** (`deck-flashcards-section`): заголовок «Flashcards», кнопка **Add Card**. Порожньо: «No flashcards yet» + кнопка **Add First Card**. Внизу **Add New Card**.
- Картка колоди (форма `FlashcardSchema`):
  - **Term** — 1–255 символів, обов’язкове.
  - **Definition** — 1–1000, обов’язкове.
  - **Example** — до 500, необов’язкове.
  - **Image URL** — валідний URL або порожньо. Є **Unsplash picker** (`features/unsplash-picker`) для пошуку зображення.
  - Перевпорядкування карток (`features/reorder-flashcards`), видалення, batch-збереження.
- **Імпорт** (`features/import-flashcards`): з текстового формату з роздільниками (`delimited-text`) або з JSON-бекапу. Є **preview** з редагуванням рядків перед збереженням.
- **Експорт** (`features/export-flashcards`).

### 6.6. Режими вивчення (`/vocab/decks/[id]/[mode]`)
Mode-параметр: `flashcards`, `learn`, `match`. Значення `test` є в `StudyMode`, але UI не знайдено, тож дизайнувати його не потрібно.

**Загальне:**
- Фільтри навчання: «Starred only» і «Due only» (див. 6.4).
- Стан «порожньо»: `StudyEmptyState`. Для **Match** потрібно **мінімум 6 карток** (інакше пояснювальна помилка «Not enough cards for Match»).
- Прогрес сесії: `session-progress` (`aria-label='Session progress'`), кнопка «Back to Decks» (повернення до колоди).
- Фінальний екран `summary`: для flashcards (`flashcards-summary`), learn (заголовок «Session Complete!»), match (`match-summary`). Дії в `study-summary-actions`.
- Збереження прогресу: індикатор «Saving...» (`progress-sync-status`), для гостя CTA «зберегти прогрес» (`GuestStudySaveProgressCta`).
- Зірка картки (`star-button`): `aria-label` «Star card» / «Unstar card», під час збереження «Saving star».
- Є індикатор «X cards due for review» (`due-badge`/`review-queue`).

**Flashcards** (`flashcards/flashcard-item`, `flashcard-player`):
- Картка перевертається по кліку або `Space` (анімація `rotateX` 180°). Кнопка **Shuffle** (іконка `Shuffle`, `aria-label='Shuffle flashcards'`), **Pronounce term** (озвучка, `aria-label`).
- Після перевертання внизу дві великі кнопки (`size='lg'`): **Don't Know (1)** (`destructive`, червона) і **Know (2)** (зелена `bg-green-600`). Гарячі клавіші `1` і `2` вказані в `aria-keyshortcuts`. `Ctrl/Cmd+J` — повтор озвучки.

**Learn** (`learn/`, адаптивна сесія):
- Вибір режиму (`learn-mode-select`): заголовок-бейдж «Learn Mode» з іконкою, дві картки: **Multiple Choice** («Fast recognition») і **Typing Recall** («Active recall»). Кнопки **Start Session** і **Back to Decks**.
- Етапи картки: `mcq` (вибір із варіантів) → `typing` (набір терміна) → `mastered`.
- Фази: `question` → `feedback` → `complete`.
- Варіанти: `multiple-choice-question`, кнопка озвучки «Pronounce term». Режим набору: поле placeholder **«Type the term...»** (`aria-label='Type the term'`), підпис «Definition» (заголовок визначення).
- Фідбек (`feedback`): «Correct!» (зелений), «Almost correct!» (майже), «Incorrect» (червоний, `role='alert'`), і рядок «Correct answer: …». Якщо прогрес не зберігся, попередження «Progress was not saved».
- Гарячі клавіші для варіантів (`use-multiple-choice-shortcuts`).

**Match** (`widgets/vocab-match`):
- Гра на пари: заголовок **Match Game** (h2), таймер (`match-timer`), плитки (`match-tile-button`). Таблиця лідерів (`match-leaderboard`, порожній стан «No completed games yet.»). Гість і авторизований користувач мають різні віджети (`guest-match`, `authenticated-match`). Підсумок `match-summary`.
- Плитки мають сторони (`MatchTileSide`) і стани вибору/правильно/неправильно (точні назви станів уточнити у коді).

---

## 7. Learning (`/learning/*`)

Розділ для тестів і тем (topics) з англійської. Є **публічний каталог**, **мої** (власні) та **редактори**.

**Маршрути:**
- Тести: `/learning/tests` (каталог), `/learning/tests/mine`, `/learning/tests/new`, `/learning/tests/[testId]`, `/learning/tests/[testId]/edit`.
- Теми: `/learning/topics` (каталог), `/learning/topics/mine`, `/learning/topics/new`, `/learning/topics/[topicId]`, `/learning/topics/[topicId]/edit`, `/learning/topics/[topicId]/exercises/[testId]`.
- Результат: `/learning/results/[attemptId]`.

### 7.1. Каталоги (тестів і тем)
Компоненти: `widgets/learning/catalog` (`learning-catalog`, `catalog-filters`, `catalog-card`, `catalog-results`), `widgets/learning/owned-library` (`owned-library-card`, `owned-library-results`, `owned-library-access-state`), `widgets/learning/page-shell`.
- **Пошук:** placeholder `Search {tests|topics}…` (тексти: «Search … titles and descriptions»).
- **English level** — `Select` з «All levels» і A1–C2.
- **Sort** — `aria-label='Sort …'`.
- **Картка:** назва, опис, рівень, кількість вправ, видимість. Стан доступу: `owned-library-access-state`.
- **Auth gate** (`learning-auth-gate`): для незалогіненого показується замок і запрошення увійти (`Sign in`).
- Помилки сторінки: `learning-page-error`.

### 7.2. Редактор тесту (`/learning/tests/new`, `/[testId]/edit`) — `LearningEditor`
Файли: `features/learning/edit-test/ui/`.
- **Метадані** (`learning-metadata-fields`): назва, опис, рівень (`English level`), видимість.
- **Групи** питань (`learning-groups-editor`).
- **Тип питання** (`learning-question-editor`) — 5 видів (`QUESTION_KIND`):
  1. **SINGLE_CHOICE** — один правильний варіант (радіо).
  2. **MULTIPLE_CHOICE** — кілька правильних (чекбокси). Текст: «Select all that apply for question N».
  3. **TEXT** — вільна відповідь. Поле «Type your answer», `aria-label='Text answer for question N'`.
  4. **GAPS** — пропуски в тексті (`gap-definition-fields`, `gap-solution-fields`). Два режими (`GAP_MODE`): **TEXT** (введення) і **SELECT** (вибір зі списку, опція «Choose…»).
  5. **MATCHING** — зіставлення лівих і правих пунктів. Для кожного лівого `Select`: «Choose a match», опція «Unanswered».
- **Мітки** (`learning-label-editor`) — редактор підписів для питань.
- **Збереження:** кнопка **Save draft** (disabled, поки немає змін). Блок **Publish and access** (h2): пояснення «Publishing uses the last saved version. Visibility changes apply…», кнопка публікації (`aria-busy` під час публікації) і зміна видимості.
- Вправи з іншої теми: «This exercise belongs to a topic. Save changes here; publish the…». Якщо доступ застарів: кнопка «Check access and reload».
- Скелетон: `learning-editor-skeleton`.

### 7.3. Проходження тесту (`/learning/tests/[testId]`, `/learning/topics/[topicId]/exercises/[testId]`) — `LearningPlayer`
Файли: `features/learning/take-test/ui/`.
- **Заголовок:** назва тесту, мітка «Learning test» (`text-sm muted`).
- **Питання** (`player-question-fieldset`) — `fieldset` з `aria-label` (наприклад «Answer for question N»). Типи відповідей:
  - `single-choice-answer` — радіо;
  - `multiple-choice-answer` — чекбокси;
  - `text-answer` — інпут;
  - `gaps-question-prompt` + `gap-answer-field` — текст з пропусками (вбудовані інпути або селекти);
  - `matching-answer` — селекти для кожного лівого пункту.
- **Кнопка відправки** (`Submit test`) змінює текст залежно від стану: `Submitting…` (спінер), `Waiting for connection…` (немає мережі), `Retry same submission` (є незавершена відправка). Disabled, поки тест не відкрито, або якщо спроба протермінована.
- Під кнопкою підказка: «Unanswered questions will be marked incorrect.», або при очікуванні мережі «The submission will continue when the connection returns.».
- **Clear answers** (outline) з’являється, коли є відповіді і тест не заблоковано.
- **Повідомлення в `role='alert'`:** «This opening expired after 24 hours…» з кнопкою **Open a new attempt**; «The result recovery window expired…» з тією ж кнопкою; помилка відкриття з кнопкою **Retry opening**.
- Внизу блок **View latest result** (outline, стан «Loading result…»). Для гостя: «Want to sign in?» і попередження «This guest result will be lost when you leave or reload this page.»
- **Ключові стани:**
  - Скелетон: «Loading learning test…» (`output`, `sr-only`).
  - «This result has expired» + «Take the test again» (тест застарів).
  - Після відправки: перехід на `/learning/results/[attemptId]`.
- Кнопки «Back to topic» (посилання) при вході з теми.

### 7.4. Результат (`/learning/results/[attemptId]`) — `LearningResultContent`
- Заголовок з назвою тесту (h1, `text-3xl`).
- Результат спроби (деталі в `learning-result-content.tsx`).
- Дії: **Take the test again** (outline) і **Back to topic** (outline, link).
- Скелетон: `learning-result-skeleton`.

### 7.5. Тема (`/learning/topics/[topicId]`) — `LearningTopicPage`
- Заголовок теми (h1, `text-3xl`).
- Вкладки (`TabsList aria-label='Topic sections'`): **Exercises** (`exercises`) і **Materials** (`materials`), підписи як у коді.
- Список вправ: кнопки переходу до вправ (`asChild` з Link) і disabled-стан з `aria-disabled`. Точні тексти кнопок уточнити у `learning-topic-page.tsx`.
- Скелетон: `learning-topic-player-skeleton`.

### 7.6. Редактор теми (`/learning/topics/new`, `/[topicId]/edit`) — `LearningTopicEditor`
Файли: `features/learning/edit-topic/ui/`, `widgets/learning/topic-editor/`.
- Заголовок «Edit topic» (h1, `text-3xl`).
- **Метадані** (`learning-topic-metadata-fields`): назва, опис, рівень, видимість.
- **Матеріали** (`learning-topic-materials-editor`): блоки контенту — абзац, заголовок, список (маркований і нумерований), цитата, зображення (`figure`, з завантаженням через `learning-material-image-upload`). Інлайн-форматування: **bold**, *italic*, underline, посилання (link з валідацією URL). Елемент `learning-material-inline-editor`.
- **Вправи** (`learning-topic-exercise-list`, h2 «Exercises»): список вправ з діями:
  - перевпорядкування (`reorder-buttons`: вгору/вниз);
  - видалення (`removal-buttons`) і відновлення (`restore-button`);
  - статуси вправ (`TOPIC_EXERCISE_STATUSES`).
- **Додати вправу з іншого тесту** (`learning-test-copy-source-picker`): модальне вікно з фільтрами (`copy-source-filters`), результатами (`copy-sources-results`) і пагінацією. Поки копіювання не завершено, показується `pending-copy-notice`.
- **Публікація** (діалог «Publish topic», h2): кнопка публікації. Потрібен тікет (`ticket`) з дедлайном.
- **Видалення теми** (`learning-topic-deletion-dialog`, h2 «Delete topic»): підтвердження з кількістю вправ, які відв’язуються і видаляються.
- **Конфлікт чернетки:** якщо чернетку змінили в іншому місці, показується банер «This draft changed elsewhere» з кнопкою перезавантаження.
- **Доступ:** якщо немає прав, показується заголовок «Draft access unavailable».
- Скелетон: `learning-topic-editor-skeleton`.

---

## 8. Спільні UI-патерни (повторюються в усьому)

- **Форми:** кожна форма = `Form` (RHF) + `FormField` + `FormItem` + `FormLabel` + `FormControl` + `FormMessage`. Помилки під полем, текст береться з Zod.
- **Кнопка submit:** під час відправки `disabled`, іконка замінюється на `Loader2` з `animate-spin`.
- **OAuth-кнопки** — тільки в auth-формах.
- **Пароль:** `PasswordInput` з показом/приховуванням.
- **Тости:** sonner, зверху, 5 с, `toast.success` / `toast.error`.
- **Порожні стани:** `EmptyState` з заголовком, описом і кнопкою дії.
- **Помилки:** `PageErrorHandler` (сторінка) і `WidgetErrorState` (віджет).
- **Скелетони:** майже кожен компонент має `*-skeleton.tsx` (`shadcn Skeleton`).
- **Бейджі:** `DeckLevelBadge` (рівень), `DeckStatusBadge` (статус), `label-badge` (мітка з кольором).
- **Підтвердження дій:** `AlertDialog` (видалення, відкликання сесії, видалення теми).
- **Зірка** для збереження картки (`star-button`) — стани: звичайна, збереження, позначена.
- **Гості** бачать CTA «зберегти прогрес» або «Sign in».
- **Адаптивність:** мобільне меню `Sheet` у шапці vocab.

---

## 9. Що можна міняти, а що ні

**Можна (дизайн):**
- Токени в `shared/styles/theme.css` (кольори, радіус, шрифт).
- Стилі в `shared/ui/core/*`, `shared/ui/*` і всі `ui/` папки `features/`, `widgets/`, `views/`.
- Класи Tailwind, розміри, відступи, іконки, тексти кнопок/заголовків (за згодою з продуктом).
- Скелетони, порожні стани, тости, layout сторінок (без зміни даних).

**Не можна (логіка):**
- Усе, що в `model/`, `api/`, `server.ts`, `*.action.ts`, `*.schema.ts`, `*.store.ts`, `use-*.ts`, `route-access.ts`, `routes.ts`.
- Схеми валідації та правила (мін./макс. довжина, обов’язковість, формат URL/email/пароля).
- Порядок і набір полів у формах, набір варіантів (статуси, рівні, видимості, типи питань).
- Гарячі клавіші та режими сесій (learn, flashcards, match).
- Маршрути та захист сторінок.

**Звернути увагу в дизайні:**
- Два бренди: «Dash Stack» (auth) і «Dash English» (vocab).
- Тексти захардкоджені англійською, без i18n (`lang='en'`).
- Колір `muted-foreground` `#B3B3B3` може бути малоконтрастним на білому для тексту (перевірити WCAG AA).
- Кнопка «Create deck» веде на `/vocab/decks?create-deck=true`, тобто модалка, а не окрема сторінка.

---

## 10. Джерела в репозиторії (для деталей)

- Загальні бізнес-правила: `docs/FUNCTIONAL-SPEC.md`, `docs/specs/`.
- Схеми: `frontend/src/entities/*/model/` і `frontend/src/features/*/model/schema*`.
- Ролі фіч: `frontend/src/features/*/index.ts` (публічний API фічі).
