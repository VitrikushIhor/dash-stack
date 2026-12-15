'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import { type User } from '@/entities/user'
import { getVisibleNavItems } from '../model/get-visible-nav-items'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { useSiteHeaderActiveItem } from '../model/use-site-header-active-item'

type SiteNavigationProps = {
  user: User | null
  items: SiteHeaderNavItem[]
  label: string
}

export function SiteNavigation({ user, items, label }: SiteNavigationProps) {
  const activeHref = useSiteHeaderActiveItem(items)

  return (
    <nav
      aria-label={label}
      className='hidden items-center gap-1 md:flex md:gap-2'
    >
      {getVisibleNavItems(items, user).map((item) => {
        const isActive = item.href === activeHref

        return (
          <Button
            asChild
            key={item.href}
            size='sm'
            variant={isActive ? 'secondary' : 'ghost'}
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
