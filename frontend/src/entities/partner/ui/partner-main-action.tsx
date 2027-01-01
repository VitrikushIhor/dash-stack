import { type ReactNode } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { LocalDateTime } from '@/shared/ui/local-date-time'
import {
  PARTNER_ACTION,
  getPartnerMainAction,
} from '../model/partner-main-action'
import type { Partner } from '../model/types'

type PartnerMainActionProps = {
  partner: Partner
  /** Shown only when I can send this person a request */
  sendAction?: ReactNode
}

export function PartnerMainAction({
  partner,
  sendAction,
}: PartnerMainActionProps) {
  const { displayName } = partner.profile
  const action = getPartnerMainAction(partner)

  switch (action.kind) {
    case PARTNER_ACTION.OPEN_CHAT:
      return (
        <Button asChild>
          <Link
            href={ROUTES.chatConversation(action.conversationId)}
            aria-label={`Open chat with ${displayName}`}
          >
            Open chat
          </Link>
        </Button>
      )
    case PARTNER_ACTION.ANSWER:
      return (
        <Button asChild>
          <Link
            href={ROUTES.partnersRequests}
            aria-label={`Answer the request from ${displayName}`}
          >
            Answer the request
          </Link>
        </Button>
      )
    case PARTNER_ACTION.SENT:
      return (
        <p className='bg-muted text-muted-foreground flex min-h-9 items-center justify-center rounded-md px-4 text-sm font-medium'>
          Request sent
        </p>
      )
    case PARTNER_ACTION.WAIT:
      return (
        <p className='text-muted-foreground text-sm'>
          You can send a new request from{' '}
          <LocalDateTime value={action.nextRequestAt} />.
        </p>
      )
    case PARTNER_ACTION.SEND:
      return sendAction
  }
}
