import { UsersIcon } from 'lucide-react'
import { ConversationKind } from '@/shared/api/social-api'
import { cn } from '@/shared/lib/utils'
import type { Conversation } from '@/entities/conversation'
import { PartnerAvatar } from '@/entities/partner'

type ConversationAvatarProps = {
  conversation: Conversation
  className?: string
}

/** Decorative: the name always stands next to it. */
export function ConversationAvatar({
  conversation: { kind, partner },
  className,
}: ConversationAvatarProps) {
  if (partner) return <PartnerAvatar profile={partner} className={className} />

  return (
    <span
      aria-hidden='true'
      className={cn(
        'bg-muted flex shrink-0 items-center justify-center rounded-full font-semibold',
        className
      )}
    >
      {kind === ConversationKind.GROUP ? <UsersIcon className='size-5' /> : '–'}
    </span>
  )
}
