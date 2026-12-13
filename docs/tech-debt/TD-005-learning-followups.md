# TD-005: Learning frontend — виправлення після FSD-епіку

- Статус: open — лишився пункт 2, решту закрито (після завершення [TD-004](TD-004-learning-frontend-fsd.md))
- Область: frontend, learning
- Виявлено: 2026-12-12, рев'ю (`origin/dev` @ `c022c822`)
- Порушує правило проєкту: частково (позначено в кожному пункті)

Епік TD-004 лише переносить файли. Ці пункти виправляємо окремими PR **після** нього. Шляхи нижче наведено за станом до епіку.

| # | Проблема | Де | Правило / смак |
|---|---|---|---|
| 1 | **Виправлено** (файл розбито на `learning-{document,question,draft,player,result}.schema.ts`; `learning-content.schema.ts` лишився тонким barrel-ом). Файл схем на 997 рядків змішує документ, питання, чернетку, плеєр і результат | `views/learning/model/learning-content.schema.ts` | смак / складність |
| 2 | **Відкладено (потрібен дизайн)**: усі операції (збереження, публікація, копіювання, видалення/відновлення вправ) ділять `reportFailure`, який скидає всі pending-операції, і спільний `feedback`; механічне розбиття по файлах не зменшить складність функції (≈480 рядків), а розбиття на під-хуки змінює поведінку обробки помилок. Робити окремо: спочатку спільний `useTopicOperationFailure`, потім під-хуки `useTopicCopy` / `useTopicExerciseRemoval` / `useTopicPublication`, з тестами на сценарії помилок. Хук на 597 рядків — god-hook редактора топіка | `views/learning/model/use-learning-topic-editor.ts` | Sonar cognitive complexity |
| 3 | **Виправлено** (спільна фабрика `learning-material-block.schema.ts`). `LearningMaterialBlock` і `LearningMaterialInlineNode` визначені у двох схемах | `learning-topic-content.schema.ts`, `learning-topic-player.schema.ts` | DRY (frontend.md §6) |
| 4 | **Частково виправлено** (тексти повідомлень винесено в `MESSAGE`; перевірка за текстом лишається як fallback, бо бекенд не завжди віддає `code`). Помилки впізнаються за текстом `error.message`, а не лише за `code` — крихко, магічні рядки | `views/learning/model/learning-errors.ts` | no magic strings |
| 5 | **Виправлено** (`MAX_LEARNING_GROUPS`, `MAX_LEARNING_QUESTIONS`). Магічні ліміти `20` груп / `100` питань без констант | `views/learning/ui/learning-groups-editor.tsx` | no magic strings / Sonar |
| 6 | **Закрито — не дублювання**: `learning-confirmation-dialog` лише обгортає `shared/ui/url-confirm-dialog`, а `use-learning-confirmation` додає специфічну логіку (типізовані дії, життєвий цикл сторінки). Власний URL-діалог підтвердження поруч із `shared/ui/url-confirm-dialog.tsx` — можливе дублювання | `use-learning-confirmation.ts`, `learning-confirmation-dialog.tsx` | DRY — перевірити |
| 7 | **Відкладено (won't do зараз)**: RSC не читає ці фільтри, тому `search-params.server.ts` був би мертвим файлом (knip). Додати, коли сторінка почне читати фільтри на сервері. nuqs-фільтри без `search-params.server.ts` | `learning-catalog-search-params.ts`, `learning-owned-library-search-params.ts` | frontend.md §3 «3 файли» |
| 8 | **Відкладено (won't do)**: суто смак, масове перейменування шумить в історії та конфліктує з відкритими гілками. Префікс `learning-` у назвах усередині слайсу `learning` (`learning-learning-*` після переносу) | усі файли | смак |
