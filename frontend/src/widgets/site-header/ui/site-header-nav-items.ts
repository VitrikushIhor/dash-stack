import { LEARNING_NAV_ITEMS } from '../model/learning-nav-items'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { VOCABULARY_NAV_ITEMS } from '../model/vocabulary-nav-items'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
} from './site-header-variants'

const SITE_HEADER_NAV_ITEMS: Record<SiteHeaderVariant, SiteHeaderNavItem[]> = {
  [SITE_HEADER_VARIANT.VOCABULARY]: VOCABULARY_NAV_ITEMS,
  [SITE_HEADER_VARIANT.LEARNING]: LEARNING_NAV_ITEMS,
}

export function getSiteHeaderNavItems(variant: SiteHeaderVariant) {
  return SITE_HEADER_NAV_ITEMS[variant]
}
