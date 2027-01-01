'use client'

import { type ReactNode } from 'react'
import Link from 'next/link'
import { InfoIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/shared/ui/core/dialog'
import { LocalDateTime } from '@/shared/ui/local-date-time'
import { Notice } from '@/shared/ui/notice'
import { REQUEST_LIMITS } from '@/entities/chat-request'
import { formatNextAttempt } from '../model/next-attempt-time'
import { type FinalFailure, SEND_FAILURE } from '../model/send-failure'

type FailureView = {
  title: string
  description: ReactNode
  /** Where to go next; without it there is only the button that closes the dialog */
  link?: { href: string; label: string }
  closeLabel?: string
  /** The text cannot be sent to this person, so it is shown for copying */
  hasLostText?: boolean
}

function getFailureView(
  failure: FinalFailure,
  displayName: string
): FailureView {
  switch (failure.kind) {
    case SEND_FAILURE.DAILY_LIMIT:
      return {
        title: `You have sent ${REQUEST_LIMITS.perDay} requests today`,
        description: `You can send the next one ${formatNextAttempt(failure.nextAttemptAt)}. People you already asked can still answer.`,
        closeLabel: 'OK',
      }
    case SEND_FAILURE.THEY_ASKED:
      return {
        title: `${displayName} has already sent you a request`,
        description:
          'You do not need to send another one. Accept it to open the chat.',
        link: { href: ROUTES.partnersRequests, label: 'Open requests' },
      }
    case SEND_FAILURE.I_ASKED:
      return {
        title: `You have already sent ${displayName} a request`,
        description: `You do not need to send another one. It stays open for ${REQUEST_LIMITS.openDays} days.`,
        link: { href: ROUTES.partnersRequestsSent, label: 'Open requests' },
      }
    case SEND_FAILURE.CHAT_OPEN:
      return {
        title: `You already have a chat with ${displayName}`,
        description: 'You do not need a request to write there.',
        link: {
          href: ROUTES.chatConversation(failure.conversationId),
          label: 'Open chat',
        },
      }
    case SEND_FAILURE.NOT_ALLOWED:
      return {
        title: 'We can’t send this request',
        description: (
          <>
            This person can’t receive requests from you right now.
            {failure.nextRequestAt && (
              <>
                {' '}
                You can send a new request from{' '}
                <LocalDateTime value={failure.nextRequestAt} roundUp />.
              </>
            )}
          </>
        ),
        hasLostText: true,
      }
    case SEND_FAILURE.NOT_AVAILABLE:
      return {
        title: 'This profile is not available',
        description: 'The person may have hidden it.',
        hasLostText: true,
      }
    case SEND_FAILURE.PROFILE_REQUIRED:
      return {
        title: 'Tell us which languages you speak',
        description: 'You need a language profile to send a request.',
        link: { href: ROUTES.partnersProfile, label: 'Fill in my profile' },
      }
  }
}

type SendFailedMessageProps = {
  failure: FinalFailure
  displayName: string
  descriptionId: string
  intro: string
  onClose: () => void
}

export function SendFailedMessage({
  failure,
  displayName,
  descriptionId,
  intro,
  onClose,
}: SendFailedMessageProps) {
  const {
    title,
    description,
    link,
    closeLabel = 'Close',
    hasLostText = false,
  } = getFailureView(failure, displayName)

  return (
    <>
      <DialogTitle className='leading-6.5 wrap-anywhere'>{title}</DialogTitle>
      <DialogDescription id={descriptionId}>{description}</DialogDescription>
      {hasLostText && (
        <Notice tone='neutral' icon={InfoIcon} title='Your text is not saved'>
          Copy it if you want to use it for someone else.
          <p className='mt-2 whitespace-pre-line select-all'>{intro}</p>
        </Notice>
      )}
      <DialogFooter className='flex-row flex-wrap justify-end'>
        <Button variant={link ? 'outline' : 'default'} onClick={onClose}>
          {closeLabel}
        </Button>
        {link && (
          <Button asChild>
            <Link href={link.href} onClick={onClose}>
              {link.label}
            </Link>
          </Button>
        )}
      </DialogFooter>
    </>
  )
}
