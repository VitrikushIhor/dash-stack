'use client'

import Link from 'next/link'
import { BadgeCheck, ChevronsUpDown, LogOut } from 'lucide-react'
import { getFileUrl } from '@/shared/api'
import { ROUTES } from '@/shared/config'
import { getUserDisplayName, getUserInitials } from '@/shared/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'
import { Button } from '@/shared/ui/core/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/core/dropdown-menu'
import { type User } from '@/entities/user'
import { useLogout } from '@/features/auth'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
} from './site-header-variants'

type SiteUserMenuProps = {
  user: User
  variant?: SiteHeaderVariant
}

export function SiteUserMenu({
  user,
  variant = SITE_HEADER_VARIANT.VOCABULARY,
}: SiteUserMenuProps) {
  const { isPending, handleLogout } = useLogout()
  const displayName = getUserDisplayName(
    user.firstName,
    user.lastName,
    user.email
  )
  const initials = getUserInitials(user.firstName, user.lastName, user.email)
  const avatarUrl = getFileUrl(user.avatar) ?? undefined
  const isCompact = variant === SITE_HEADER_VARIANT.LEARNING

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`User menu: ${displayName}, ${user.email}`}
          className='h-auto min-w-0 justify-start gap-2 px-1.5 py-1'
          variant='ghost'
        >
          <Avatar
            className={isCompact ? 'size-8 rounded-full' : 'size-9 rounded-lg'}
          >
            <AvatarImage src={avatarUrl} alt={displayName} />
            <AvatarFallback
              className={isCompact ? 'rounded-full text-xs' : 'rounded-lg'}
            >
              {initials}
            </AvatarFallback>
          </Avatar>
          {isCompact ? (
            <span className='hidden text-sm font-medium sm:inline'>
              {user.firstName || displayName}
            </span>
          ) : (
            <>
              <span className='hidden min-w-0 text-start leading-tight sm:grid'>
                <span className='truncate text-sm font-semibold'>
                  {displayName}
                </span>
                <span className='text-muted-foreground truncate text-xs font-normal'>
                  {user.email}
                </span>
              </span>
              <ChevronsUpDown className='size-4 shrink-0' />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className='min-w-56 rounded-lg'
        align={isCompact ? 'end' : 'start'}
      >
        <DropdownMenuLabel className='font-normal'>
          <div className='grid text-sm leading-tight'>
            <span className='truncate font-semibold'>{displayName}</span>
            <span className='text-muted-foreground truncate text-xs'>
              {user.email}
            </span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href={ROUTES.settings}>
              <BadgeCheck />
              Profile
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant='destructive'
          disabled={isPending}
          onClick={() => handleLogout()}
        >
          <LogOut />
          {isPending ? 'Signing out...' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
