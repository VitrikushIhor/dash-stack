'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import { type User } from '@/entities/user'
import { getVisibleNavItems } from '../model/get-visible-nav-items'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { useSiteHeaderActiveItem } from '../model/use-site-header-active-item'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
  getNavItemStyles,
} from './site-header-variants'

type SiteNavigationProps = {
  user: User | null
  items: SiteHeaderNavItem[]
  label: string
  variant?: SiteHeaderVariant
}

export function SiteNavigation({
  user,
  items,
  label,
  variant = SITE_HEADER_VARIANT.VOCABULARY,
}: SiteNavigationProps) {
  const activeHref = useSiteHeaderActiveItem(items)

  return (
    <nav
      aria-label={label}
      className='hidden items-center gap-1 md:flex md:gap-2'
    >
      {getVisibleNavItems(items, user).map((item) => {
        const isActive = item.href === activeHref
        const styles = getNavItemStyles(variant, isActive)

        return (
          <Button
            asChild
            key={item.href}
            className={styles.className}
            size='sm'
            variant={styles.buttonVariant}
          >
            <Link aria-current={isActive ? 'page' : undefined} href={item.href}>
              {item.label}
            </Link>
          </Button>
        )
      })}
    </nav>
  )
}
