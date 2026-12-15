'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { Skeleton } from '@/shared/ui/core/skeleton'
import { LogoIcon } from '@/shared/ui/icons'
import { ThemeSwitch } from '@/shared/ui/theme-switch'
import { type User } from '@/entities/user'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { SiteHeaderActions } from './site-header-actions'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
  getSiteHeaderVariant,
} from './site-header-variants'
import { SiteMobileMenu } from './site-mobile-menu'
import { SiteNavigation } from './site-navigation'
import { SiteUserMenu } from './site-user-menu'

type SiteHeaderProps = {
  user: User | null
  brand: { label: string; href: string }
  navLabel: string
  mobileMenuTitle: string
  items: SiteHeaderNavItem[]
  variant?: SiteHeaderVariant
}

export function SiteHeader({
  user,
  brand,
  navLabel,
  mobileMenuTitle,
  items,
  variant = SITE_HEADER_VARIANT.VOCABULARY,
}: SiteHeaderProps) {
  const config = getSiteHeaderVariant(variant)
  const userMenu = user && (
    <SiteHeaderActions
      fallback={<Skeleton className={config.userMenuFallback} />}
    >
      <SiteUserMenu user={user} variant={variant} />
    </SiteHeaderActions>
  )

  return (
    <header className={config.header}>
      <div className={config.container}>
        {config.isUserMenuFirst && userMenu ? (
          userMenu
        ) : (
          <Link className={config.brand} href={brand.href}>
            {config.hasBrandIcon && <LogoIcon />}
            {brand.label}
          </Link>
        )}
        <Suspense fallback={<Skeleton className='h-10 w-40 rounded-md' />}>
          <SiteNavigation
            items={items}
            label={navLabel}
            user={user}
            variant={variant}
          />
        </Suspense>
        <div className='ms-auto flex items-center gap-2'>
          <SiteHeaderActions
            fallback={<Skeleton className='size-10 rounded-full' />}
          >
            <ThemeSwitch />
          </SiteHeaderActions>
          {!config.isUserMenuFirst && userMenu}
          <SiteHeaderActions
            fallback={<Skeleton className='size-10 rounded-md md:hidden' />}
          >
            <Suspense fallback={<Skeleton className='h-10 w-40 rounded-md' />}>
              <SiteMobileMenu
                items={items}
                title={mobileMenuTitle}
                user={user}
                variant={variant}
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
