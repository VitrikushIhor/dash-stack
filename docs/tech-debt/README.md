# Технічний борг

Сюди записуємо проблеми, які помітили (на рев'ю, під час роботи), але свідомо **не виправляємо зараз**.
Один запис = один файл `TD-NNN-<коротка-назва>.md`. Коли беремо в роботу — створюємо картку `[TECH]` за шаблоном [docs/scrum/templates/tech-task.md](../scrum/templates/tech-task.md) і ставимо посилання в запис.

## Статуси

- `open` — зафіксовано, рішення про виправлення ще немає.
- `needs-decision` — спершу треба домовитись, як правильно.
- `planned` — є картка / PR.
- `done` — виправлено (запис лишаємо з посиланням на PR).

## Реєстр

| ID | Тема | Область | Статус | Звідки |
|---|---|---|---|---|
| [TD-001](TD-001-di-string-tokens.md) | DI-токени портів рядками | backend (усі модулі, почати з vocab) | open | рев'ю Vocab, 2026-12-12 |
| [TD-002](TD-002-frontend-api-endpoints.md) | Шляхи REST API захардкоджені в `*-api.ts` | frontend `entities/*/api` | open | рев'ю Vocab, 2026-12-12 |
| [TD-003](TD-003-module-docs.md) | Документація модулів / слайсів | backend + frontend | needs-decision | рев'ю Vocab, 2026-12-12 |
| [TD-004](TD-004-learning-frontend-fsd.md) | Фронтенд Learning цілком у `views/learning` | frontend learning | done | рев'ю, 2026-12-12 |
| [TD-005](TD-005-learning-followups.md) | Learning: виправлення після FSD-епіку | frontend learning | open (відкладено п. 4, 7, 8) | рев'ю, 2026-12-12 |
| [TD-006](TD-006-vocab-review-remainder.md) | Vocab: залишок рев'ю (Unsplash-виняток, контролери/DTO, репозиторії, фронт-фічі) | backend + frontend vocab | open | рев'ю Vocab, 2026-12-13 |
| [TD-007](TD-007-learning-ttl-data-to-redis.md) | Learning: TTL-дані й cron-очищення в Postgres замінити на Redis | backend learning | needs-decision | рев'ю backend learning, 2026-12-14 |
| [TD-008](TD-008-module-layout-inconsistencies.md) | Розкладка backend-модулів: `dto`/`dtos`, `constant`/`constants`, два `maintenance` | backend (learning, vocab) | needs-decision | опис правил розкладки, 2026-12-15 |
| [TD-009](TD-009-admin-moderation-workspace-integration.md) | `admin-moderation` у pnpm workspace без CI, pre-commit, Docker, prod-auth (G6); токени й Zod-схеми скопійовано з `frontend` | admin-moderation, CI, root tooling | open | планування Angular-консолі, 2026-12-16 |

## Шаблон запису

```markdown
# TD-NNN: <назва>

- Статус: open
- Область: <модуль / шар>
- Виявлено: <дата>, <де>
- Порушує правило проєкту: так (<посилання на правило>) / ні (смак)

## Проблема
## Де (файл:рядок, цифри)
## Чому це погано
## Пропозиція
## Обсяг і ризики
```
