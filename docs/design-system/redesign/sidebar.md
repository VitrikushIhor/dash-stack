# App sidebar redesign

Read [`README.md`](./README.md) first.

| Expanded, light, Blue | Expanded, dark, Indigo |
| --- | --- |
| ![Expanded light](./screens/sidebar-01-expanded-light.png) | ![Expanded dark](./screens/sidebar-02-expanded-dark.png) |

| Icon mode, light, Teal |
| --- |
| ![Icon mode](./screens/sidebar-03-icon-mode.png) |

Sources: [`sidebar-01-expanded-light.dc.html`](./source/sidebar-01-expanded-light.dc.html), [`sidebar-02-expanded-dark.dc.html`](./source/sidebar-02-expanded-dark.dc.html), [`sidebar-03-icon-mode.dc.html`](./source/sidebar-03-icon-mode.dc.html). The three files share one layout; only the colours differ, to show that the component takes every colour from tokens.

Code: `widgets/layout/ui/app-sidebar.tsx`, `nav-group.tsx`, `nav-user.tsx`, `data/sidebar-data.ts`, `types.ts`; shadcn parts in `shared/ui/core/sidebar.tsx`.

## Structure

- `SidebarHeader`: workspace switcher (`teamSwitcher`). Logo tile in `sidebar-primary`, name, "Personal workspace" or the organization name, `ChevronsUpDown`.
- `SidebarContent`, groups from `getSidebarData()`:
  - **Study**
    - Vocabulary (collapsible, `BookOpen`-style icon): My decks (`GlobalDueCount` badge), Catalog, Create deck (`/vocab/decks?create-deck=true`)
    - Learning (collapsible, `GraduationCap`): Tests, My tests, Topics, My topics (`ROUTES.learningTests`, `learningTestsMine`, `learningTopics`, `learningTopicsMine`)
    - Partners (link, `UserSearch`) and Chat (link, `MessagesSquare`): `ROUTES.partners`, `ROUTES.chat`. Only with `NEXT_PUBLIC_SOCIAL_CHAT_ENABLED`
  - **Workspace**: Organizations, Tasks, Calendar (Tasks and Calendar only with an org `slug`, as today)
  - **Account**: Settings
- `SidebarFooter`: `NavUser` (avatar, name, email, `ChevronsUpDown`, account menu). Today the footer is empty.
- Remove the demo group "Pages → Auth" (Sign in, Sign up, Forgot password, OTP).

Badges: the due badge moves to the "My decks" sub-item. `NavCollapsible` items need `badge` on sub-items, which `nav-group.tsx` already renders.

## States

- Item hover and active: `bg-sidebar-accent text-sidebar-accent-foreground`, active weight `font-medium`/`font-semibold`.
- Active item's icon: `text-sidebar-primary`. A collapsible parent whose child is active also gets the primary icon colour.
- Collapsible open: chevron rotated 90°, sub-items in `SidebarMenuSub` with the left rail `border-sidebar-border`.
- Icon mode (`collapsible='icon'`): 3rem rail, icons centred, group labels replaced by a divider; a collapsible parent opens `SidebarMenuCollapsedDropdown` with its sub-items; tooltips with the item title.
- Focus: `ring-sidebar-ring`.

## Tokens

| Part | Classes |
| --- | --- |
| Sidebar | `bg-sidebar text-sidebar-foreground border-sidebar-border` |
| Group label | `text-sidebar-foreground/70` |
| Item hover, active | `bg-sidebar-accent text-sidebar-accent-foreground` |
| Active icon | `text-sidebar-primary` |
| Logo tile, badges | `bg-sidebar-primary text-sidebar-primary-foreground` |
| Sub-menu rail, dividers | `border-sidebar-border` |
| Focus | `ring-sidebar-ring` |

No hex values in the component. The `sidebar-*` tokens alias the base tokens (`theme.css`), so the Blue, Indigo and Teal palettes (`palettes.css`) and dark mode apply without extra code.

## Not changed

`collapsible` and `variant` from `useLayout()`, `SidebarRail`, the Theme Settings drawer, `AuthenticatedLayout`, routes.
