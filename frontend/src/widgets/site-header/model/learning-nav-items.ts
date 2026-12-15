import { ROUTES } from '@/shared/config'
import { type SiteHeaderNavItem } from './site-header.types'

export const LEARNING_NAV_ITEMS: SiteHeaderNavItem[] = [
  {
    label: 'Decks',
    href: ROUTES.vocabCatalog,
    match: (pathname) =>
      pathname === ROUTES.vocabCatalog ||
      pathname.startsWith(ROUTES.vocabDecks),
  },
  {
    label: 'Tests',
    href: ROUTES.learningTests,
    match: (pathname) =>
      pathname.startsWith(ROUTES.learningTests) ||
      pathname.startsWith(ROUTES.learningResults),
  },
  {
    label: 'Topics',
    href: ROUTES.learningTopics,
    match: (pathname) => pathname.startsWith(ROUTES.learningTopics),
  },
]
