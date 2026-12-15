import { ROUTES } from '@/shared/config'
import {
  type SiteHeaderNavItem,
  type SiteHeaderSearchParams,
} from './site-header.types'

const CREATE_DECK_SEARCH_PARAM = 'create-deck'

function isCreateDeck(pathname: string, searchParams: SiteHeaderSearchParams) {
  return (
    pathname === ROUTES.vocabDecks &&
    searchParams.get(CREATE_DECK_SEARCH_PARAM) === 'true'
  )
}

export const VOCABULARY_NAV_ITEMS: SiteHeaderNavItem[] = [
  {
    label: 'Catalog',
    href: ROUTES.vocabCatalog,
    match: (pathname) => pathname === ROUTES.vocabCatalog,
  },
  {
    label: 'My decks',
    href: ROUTES.vocabDecks,
    match: (pathname, searchParams) =>
      pathname.startsWith(ROUTES.vocabDecks) &&
      !isCreateDeck(pathname, searchParams),
    requiresUser: true,
  },
  {
    label: 'Create deck',
    href: ROUTES.vocabCreateDeck,
    match: isCreateDeck,
    requiresUser: true,
  },
]
