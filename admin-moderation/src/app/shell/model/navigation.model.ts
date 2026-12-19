import type { Capability } from './capability.model'

export type NavItem = {
  label: string
  /** Absolute router path. */
  path: string
  /** Lucide icon name, registered by the sidebar. */
  icon: string
  capability: Capability
  /** Other path prefixes opened from this item, which keep it marked as the current page. */
  alsoActiveOn?: readonly string[]
}

/** First focusable element of the console: jumps past the sidebar and header to the page. */
export const SKIP_TO_CONTENT_LABEL = 'Skip to main content'

export type NavGroup = { label: string; items: readonly NavItem[] }

/** Sidebar navigation (design README "Shell and navigation"). Items a role lacks are removed. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Content',
    items: [
      {
        label: 'Find content',
        path: '/',
        icon: 'lucideSearch',
        capability: 'canReview',
        alsoActiveOn: ['/tests', '/topics'],
      },
    ],
  },
  {
    label: 'Cases',
    items: [
      {
        label: 'Resolve case',
        path: '/cases/resolve',
        icon: 'lucideCircleCheck',
        capability: 'canResolve',
      },
      {
        label: 'Permanent deletion',
        path: '/deletion',
        icon: 'lucideTrash2',
        capability: 'canPurge',
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        label: 'Platform roles',
        path: '/roles',
        icon: 'lucideShield',
        capability: 'canManageRoles',
      },
      { label: 'Audit log', path: '/audit', icon: 'lucideList', capability: 'canReadAudit' },
    ],
  },
]

/** Groups with only the items the capability check allows; empty groups are dropped. */
export function visibleNavGroups(
  groups: readonly NavGroup[],
  can: (capability: Capability) => boolean
): NavGroup[] {
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => can(item.capability)) }))
    .filter((group) => group.items.length > 0)
}
