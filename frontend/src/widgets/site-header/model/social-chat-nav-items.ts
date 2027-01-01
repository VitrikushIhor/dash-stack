import { ROUTES } from '@/shared/config'
import { type SiteHeaderNavItem } from './site-header.types'

export const SOCIAL_CHAT_NAV_ITEMS: SiteHeaderNavItem[] = [
  {
    label: 'Partners',
    href: ROUTES.partners,
    match: (pathname) => pathname.startsWith(ROUTES.partners),
    requiresUser: true,
  },
  {
    label: 'Chat',
    href: ROUTES.chat,
    match: (pathname) => pathname.startsWith(ROUTES.chat),
    requiresUser: true,
  },
]
