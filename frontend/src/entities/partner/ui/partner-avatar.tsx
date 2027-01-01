import { getFileUrl } from '@/shared/api'
import type { PublicProfile } from '@/shared/api/social-api'
import { cn } from '@/shared/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'

const FALLBACK_COLORS = [
  'bg-chart-1/20',
  'bg-chart-2/20',
  'bg-chart-3/20',
  'bg-chart-4/20',
  'bg-chart-5/20',
] as const

const MAX_INITIALS = 2

/** The same person always has the same colour. */
function getFallbackColor(userId: string): string {
  const sum = Array.from(userId).reduce(
    (total, character) => total + (character.codePointAt(0) ?? 0),
    0
  )

  return FALLBACK_COLORS[sum % FALLBACK_COLORS.length]
}

// By code points, because a name can start with an emoji.
function getNameInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, MAX_INITIALS)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
}

type PartnerAvatarProps = {
  profile: Pick<PublicProfile, 'userId' | 'displayName' | 'avatarKey'>
  className?: string
}

/** Decorative: the name always stands next to it. */
export function PartnerAvatar({
  profile: { userId, displayName, avatarKey },
  className,
}: PartnerAvatarProps) {
  return (
    <Avatar aria-hidden='true' className={cn('size-12', className)}>
      <AvatarImage
        src={getFileUrl(avatarKey)}
        alt=''
        className='object-cover'
      />
      <AvatarFallback className={cn('font-semibold', getFallbackColor(userId))}>
        {getNameInitials(displayName)}
      </AvatarFallback>
    </Avatar>
  )
}
