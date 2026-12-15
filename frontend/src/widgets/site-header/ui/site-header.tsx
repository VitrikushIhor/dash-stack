'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { Skeleton } from '@/shared/ui/core/skeleton'
import { ThemeSwitch } from '@/shared/ui/theme-switch'
import { type User } from '@/entities/user'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { SiteHeaderActions } from './site-header-actions'
import { SiteMobileMenu } from './site-mobile-menu'
import { SiteNavigation } from './site-navigation'
import { SiteUserMenu } from './site-user-menu'

type SiteHeaderProps = {
  user: User | null
  brand: { label: string; href: string }
  navLabel: string
  mobileMenuTitle: string
  items: SiteHeaderNavItem[]
}

export function SiteHeader({
  user,
  brand,
  navLabel,
  mobileMenuTitle,
  items,
}: SiteHeaderProps) {
  return (
    <header className='bg-background/95 border-b backdrop-blur'>
      <div className='flex h-16 items-center gap-3 p-4 sm:gap-4'>
        {user ? (
          <SiteHeaderActions
            fallback={<Skeleton className='h-11 w-44 rounded-md' />}
          >
            <SiteUserMenu user={user} />
          </SiteHeaderActions>
        ) : (
          <Link
            className='shrink-0 font-semibold tracking-tight'
            href={brand.href}
          >
            {brand.label}
          </Link>
        )}
        <Suspense fallback={<Skeleton className='h-10 w-40 rounded-md' />}>
          <SiteNavigation items={items} label={navLabel} user={user} />
        </Suspense>
        <div className='ms-auto flex items-center gap-2'>
          <SiteHeaderActions
            fallback={<Skeleton className='size-10 rounded-full' />}
          >
            <ThemeSwitch />
          </SiteHeaderActions>
          <SiteHeaderActions
            fallback={<Skeleton className='size-10 rounded-md md:hidden' />}
          >
            <Suspense fallback={<Skeleton className='h-10 w-40 rounded-md' />}>
              <SiteMobileMenu
                items={items}
                title={mobileMenuTitle}
                user={user}
              />
            </Suspense>
          </SiteHeaderActions>
          {!user && (
            <Button asChild size='sm' variant='outline'>
              <Link href={ROUTES.signIn}>Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
