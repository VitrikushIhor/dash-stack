'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { type SiteHeaderNavItem } from './site-header.types'

export function useSiteHeaderActiveItem(items: SiteHeaderNavItem[]) {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  return items.find((item) => item.match(pathname, searchParams))?.href ?? null
}
