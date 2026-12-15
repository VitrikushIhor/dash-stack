'use client'

import Link from 'next/link'
import { Menu } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui/core/sheet'
import { type User } from '@/entities/user'
import { getVisibleNavItems } from '../model/get-visible-nav-items'
import { useSiteHeaderActiveItem } from '../model/use-site-header-active-item'
import { getSiteHeaderNavItems } from './site-header-nav-items'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
  getNavItemStyles,
} from './site-header-variants'

type SiteMobileMenuProps = {
  user: User | null
  title: string
  variant?: SiteHeaderVariant
}

export function SiteMobileMenu({
  user,
  title,
  variant = SITE_HEADER_VARIANT.VOCABULARY,
}: SiteMobileMenuProps) {
  const items = getSiteHeaderNavItems(variant)
  const activeHref = useSiteHeaderActiveItem(items)

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          aria-label='Open menu'
          className='md:hidden'
          size='icon'
          variant='ghost'
        >
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side='right'>
        <SheetTitle className='px-4 pt-4'>{title}</SheetTitle>
        <nav
          aria-label={`${title} mobile navigation`}
          className='flex flex-col gap-2 px-4'
        >
          {getVisibleNavItems(items, user).map((item) => {
            const isActive = item.href === activeHref
            const styles = getNavItemStyles(variant, isActive, 'justify-start')

            return (
              <SheetClose asChild key={item.href}>
                <Button
                  asChild
                  className={styles.className}
                  variant={styles.buttonVariant}
                >
                  <Link
                    aria-current={isActive ? 'page' : undefined}
                    href={item.href}
                  >
                    {item.label}
                  </Link>
                </Button>
              </SheetClose>
            )
          })}
          {!user && (
            <SheetClose asChild>
              <Button asChild className='justify-start' variant='outline'>
                <Link href={ROUTES.signIn}>Sign in</Link>
              </Button>
            </SheetClose>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  )
}
