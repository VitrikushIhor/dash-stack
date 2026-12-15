# Redesign handoff: Learning screens and app sidebar

This folder hands the new design over to implementation. It covers the Learning area (8 screens) and the app sidebar (3 states).

The design only changes how things look. All logic (fields, options, statuses, limits, routes, copy) was checked against `dev` at `d005916` (`backend/schema/learning.graphql` and `frontend/src/**/learning`). Change `ui/` only. Do not touch `model/`, `api/`, `*.schema.ts`, `*.action.ts`, `*.store.ts`, `use-*.ts`, `route-access.ts` or `routes.ts`. See [`../ui-logic-map.md`](../ui-logic-map.md).

## What is in this folder

| Path | What it is | Use it for |
| --- | --- | --- |
| [`learning.md`](./learning.md) | Spec for the 8 Learning screens | What each screen shows, which component owns it, what changes vs. current code |
| [`sidebar.md`](./sidebar.md) | Spec for the app sidebar | Navigation data, shadcn parts, `sidebar-*` tokens |
| [`screens/`](./screens) | PNG of every artboard, 1:1 | How it should look |
| [`source/`](./source) | HTML of every artboard | Exact spacing, sizes, radii, copy and `aria-*` labels |

Live canvas, always newer than these files: <https://claude.ai/artifact/7C7DE53KgQWDAVsHQhZvSw> (pages "Learning screens" and "Sidebar").

The PNG and HTML files are a snapshot. If the canvas changes, re-export both.

## How to read the source HTML

The `.dc.html` files come from a design canvas. Their markup is plain HTML with inline styles. `{{…}}`, `<sc-for>` and `<sc-if>` are the canvas's template syntax; the sample data is in the `<script>` at the bottom. Ignore `support.js` and `<x-dc>`.

Values are written as hex and px. In code, never copy the hex: use the token from this table.

| Hex in mockups | Meaning | Tailwind / token in code |
| --- | --- | --- |
| `#FFFFFF` on cards, header | surface | `bg-card`, `bg-background` |
| `#F5F6FA` page ground | page background | `bg-muted/40` on the page wrapper (cards stay `bg-card`) |
| `#202224` | text | `text-foreground` |
| `#5F6670` | secondary text | `text-muted-foreground` (see note 1) |
| `#E0E0E0`, `#EEF0F4` | borders, dividers | `border`, `border-border` |
| `#2F66E8` filled buttons, links | primary | `bg-primary text-primary-foreground`, `text-primary` (see note 2) |
| `#EEF3FF` | active nav, selected option | `bg-primary/10` with `text-primary` |
| `#E6F7F4` / `#00735F` | correct, published, level A | `bg-success/10` with `text-emerald-700 dark:text-emerald-400` (as in `answer-lines.tsx`) |
| `#FDECEA` / `#B42318` | incorrect, restricted, errors | `bg-destructive/10` with `text-destructive` |
| `#FFF6DE` / `#8A5A00` | warnings, draft, partial points | `bg-warning/20` with `text-amber-800 dark:text-amber-300` |
| `#F8EDFE` / `#8A2BB0` | level C | `bg-chart-4/15` with `text-purple-700 dark:text-purple-300` |
| `#DC2F1E` | destructive buttons | `Button variant='destructive'` |

Radii: cards 14px = `rounded-xl`, controls 8px = `rounded-md`, alerts and tab lists 10px = `rounded-lg`, pills `rounded-full`. Font: Inter (already loaded). Control height 36px = `h-9`.

Notes:
1. In the default Blue palette `--muted-foreground` is `#B3B3B3` (2.1:1 on white). The mockups use `#5F6670` (5.8:1). The Indigo and Teal palettes already use a dark value. Changing the Blue value in `theme.css` is a separate tech task.
2. The mockups fill buttons with `#2F66E8` (white text 5.0:1) where the Blue palette's `--primary` is `#4880FF` (3.6:1). Same kind of tech task. In code, use `bg-primary` either way.
3. Every screen must keep working with all palettes (Blue, Indigo, Teal) and in dark mode. That holds automatically when only tokens are used.

## Suggested prompt for planning

```text
Read docs/design-system/redesign/README.md, learning.md and sidebar.md, look at every PNG
in docs/design-system/redesign/screens, and read docs/design-system/ui-logic-map.md.
Split the redesign into epics, features and tech tasks using docs/scrum/templates
(epic.md, feature.md, tech-task.md) and docs/scrum/card-guide.md.
Change ui/ only; keep logic, schemas and routes. Save the result to docs/scrum/backlog/redesign.md.
```
