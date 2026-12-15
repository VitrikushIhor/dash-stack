import { type User } from '@/entities/user'
import { type SiteHeaderNavItem } from './site-header.types'

export function getVisibleNavItems(
  items: SiteHeaderNavItem[],
  user: User | null
) {
  return items.filter((item) => !item.requiresUser || user)
}
