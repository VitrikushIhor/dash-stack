'use client'

import { type ReactNode, useEffect, useRef } from 'react'
import Link from 'next/link'
import { CircleAlertIcon, ClockIcon } from 'lucide-react'
import { RequestBox, RequestStatus } from '@/shared/api/social-api'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { Notice } from '@/shared/ui/notice'
import { type ChatRequest, REQUEST_LIMITS } from '@/entities/chat-request'
import { type ClosedRequest, REQUEST_IS_GONE } from '../model/closed-request'

type NoticeView = { title: string; text: string; hasProfileLink: boolean }

const NOT_IN_LIST = 'It is no longer in your list.'
const STAYS_OPEN = `Requests stay open for ${REQUEST_LIMITS.openDays} days.`

const isMine = ({ box }: ChatRequest) => box === RequestBox.OUTGOING

function getAcceptedTitle(request: ChatRequest): string {
  return isMine(request)
    ? `${request.partner.displayName} accepted this request`
    : 'You have already accepted this request'
}

function getCancelledTitle(request: ChatRequest): string {
  return isMine(request)
    ? 'You have already cancelled this request'
    : `${request.partner.displayName} cancelled this request`
}

function getNoticeView({ request, reason }: ClosedRequest): NoticeView {
  const { displayName } = request.partner

  switch (reason) {
    case RequestStatus.EXPIRED:
      return {
        title: 'This request expired',
        text: isMine(request)
          ? `${STAYS_OPEN} ${NOT_IN_LIST}`
          : `${STAYS_OPEN} You can send your own request to ${displayName}.`,
        hasProfileLink: !isMine(request),
      }
    case RequestStatus.ACCEPTED:
      return {
        title: getAcceptedTitle(request),
        text: `Your chat with ${displayName} is open.`,
        hasProfileLink: true,
      }
    case RequestStatus.CANCELLED:
      return {
        title: getCancelledTitle(request),
        text: NOT_IN_LIST,
        hasProfileLink: false,
      }
    case RequestStatus.DECLINED:
      return {
        title: 'You have already declined this request',
        text: NOT_IN_LIST,
        hasProfileLink: false,
      }
    case RequestStatus.PENDING:
    case REQUEST_IS_GONE:
      return {
        title: 'This request is not available any more',
        text: NOT_IN_LIST,
        hasProfileLink: false,
      }
  }
}

type ClosedRequestNoticeProps = {
  closed: ClosedRequest
  onRefresh: () => void
}

/** Takes the focus, because the button that was pressed leaves the page with its request. */
export function ClosedRequestNotice({
  closed,
  onRefresh,
}: ClosedRequestNoticeProps) {
  const noticeRef = useRef<HTMLDivElement>(null)
  const { title, text, hasProfileLink } = getNoticeView(closed)
  const { displayName, userId } = closed.request.partner
  const isExpired = closed.reason === RequestStatus.EXPIRED

  useEffect(() => noticeRef.current?.focus(), [closed])

  const action: ReactNode = hasProfileLink ? (
    <Button
      asChild
      variant='outline'
      className='h-auto min-h-9 whitespace-normal'
    >
      <Link href={ROUTES.partner(userId)}>Open {displayName}’s profile</Link>
    </Button>
  ) : (
    <Button variant='outline' onClick={onRefresh}>
      Refresh the list
    </Button>
  )

  return (
    <Notice
      ref={noticeRef}
      tabIndex={-1}
      role={isExpired ? 'alert' : 'status'}
      tone={isExpired ? 'warning' : 'neutral'}
      icon={isExpired ? ClockIcon : CircleAlertIcon}
      title={title}
      action={action}
      className='focus-visible:outline-ring outline-none focus-visible:outline-2'
    >
      {text}
    </Notice>
  )
}
