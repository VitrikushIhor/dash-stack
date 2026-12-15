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
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { useSiteHeaderActiveItem } from '../model/use-site-header-active-item'

type SiteMobileMenuProps = {
  user: User | null
  items: SiteHeaderNavItem[]
  title: string
}

export function SiteMobileMenu({ user, items, title }: SiteMobileMenuProps) {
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

            return (
              <SheetClose asChild key={item.href}>
                <Button
                  asChild
                  className='justify-start'
                  variant={isActive ? 'secondary' : 'ghost'}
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
