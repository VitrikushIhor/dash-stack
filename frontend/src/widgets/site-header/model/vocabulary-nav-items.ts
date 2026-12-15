import { ROUTES } from '@/shared/config'
import {
  type SiteHeaderNavItem,
  type SiteHeaderSearchParams,
} from './site-header.types'

function isCreateDeck(pathname: string, searchParams: SiteHeaderSearchParams) {
  return (
    pathname === ROUTES.vocabDecks && searchParams.get('create-deck') === 'true'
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
    href: `${ROUTES.vocabDecks}?create-deck=true`,
    match: isCreateDeck,
    requiresUser: true,
  },
]
