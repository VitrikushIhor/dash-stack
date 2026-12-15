import { describe, expect, it } from 'vitest'
import { type User } from '@/entities/user'
import { getVisibleNavItems } from './get-visible-nav-items'
import { type SiteHeaderSearchParams } from './site-header.types'
import { VOCABULARY_NAV_ITEMS } from './vocabulary-nav-items'

const noParams: SiteHeaderSearchParams = { get: () => null }
const createDeckParams: SiteHeaderSearchParams = {
  get: (name) => (name === 'create-deck' ? 'true' : null),
}
const owner = {
  id: 'owner',
  firstName: 'Admin',
  email: 'admin@example.test',
} satisfies User

function getActiveLabels(
  pathname: string,
  searchParams: SiteHeaderSearchParams
) {
  return VOCABULARY_NAV_ITEMS.filter((item) =>
    item.match(pathname, searchParams)
  ).map((item) => item.label)
}

describe('VOCABULARY_NAV_ITEMS', () => {
  it('should_match_only_catalog_on_the_catalog_route', () => {
    expect(getActiveLabels('/vocab/catalog', noParams)).toEqual(['Catalog'])
  })

  it('should_match_my_decks_on_nested_deck_routes', () => {
    expect(getActiveLabels('/vocab/decks/deck-1/edit', noParams)).toEqual([
      'My decks',
    ])
  })

  it('should_match_create_deck_instead_of_my_decks_when_the_create_flag_is_set', () => {
    expect(getActiveLabels('/vocab/decks', createDeckParams)).toEqual([
      'Create deck',
    ])
  })

  it('should_not_match_create_deck_flag_outside_the_decks_route', () => {
    expect(getActiveLabels('/vocab/catalog', createDeckParams)).toEqual([
      'Catalog',
    ])
  })
})

describe('getVisibleNavItems', () => {
  it('should_hide_items_that_require_a_user_from_guests', () => {
    expect(
      getVisibleNavItems(VOCABULARY_NAV_ITEMS, null).map((item) => item.label)
    ).toEqual(['Catalog'])
  })

  it('should_show_every_item_to_a_signed_in_user', () => {
    expect(
      getVisibleNavItems(VOCABULARY_NAV_ITEMS, owner).map((item) => item.label)
    ).toEqual(['Catalog', 'My decks', 'Create deck'])
  })
})
