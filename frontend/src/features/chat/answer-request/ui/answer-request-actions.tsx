'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ROUTES } from '@/shared/config'
import { type ChatRequest, chatRequestApi } from '@/entities/chat-request'
import { type ClosedRequest } from '../model/closed-request'
import { useAnswer } from '../model/use-answer'
import { PendingButton } from './pending-button'

const ANSWER = { ACCEPT: 'ACCEPT', DECLINE: 'DECLINE' } as const

type Answer = (typeof ANSWER)[keyof typeof ANSWER]

type AnswerRequestActionsProps = {
  request: ChatRequest
  /** The chat is open, and its page opens next */
  onAccepted: () => void
  onDeclined: () => void
  onClosed: (closed: ClosedRequest) => void
}

export function AnswerRequestActions({
  request,
  onAccepted,
  onDeclined,
  onClosed,
}: AnswerRequestActionsProps) {
  const router = useRouter()
  const [isOpeningChat, startOpeningChat] = useTransition()
  const { pending, hasFailed, answer } = useAnswer<Answer>({
    request,
    onClosed,
  })
  const { displayName } = request.partner
  const isBusy = pending !== null || isOpeningChat

  const decline = () =>
    answer(ANSWER.DECLINE, chatRequestApi.decline, onDeclined)

  const accept = () =>
    answer(ANSWER.ACCEPT, chatRequestApi.accept, ({ conversationId }) => {
      onAccepted()
      startOpeningChat(() =>
        router.push(ROUTES.chatConversation(conversationId))
      )
    })

  return (
    <div className='space-y-2'>
      <div className='flex flex-wrap gap-2'>
        <PendingButton
          variant='outline'
          aria-label={`Decline the request from ${displayName}`}
          isBusy={isBusy}
          isPending={pending === ANSWER.DECLINE}
          onPress={() => void decline()}
        >
          Decline
        </PendingButton>
        <PendingButton
          aria-label={`Accept and chat with ${displayName}`}
          isBusy={isBusy}
          isPending={pending === ANSWER.ACCEPT || isOpeningChat}
          onPress={() => void accept()}
        >
          Accept and chat
        </PendingButton>
      </div>
      {hasFailed && (
        <p role='alert' className='text-destructive text-sm'>
          Couldn’t send your answer. Check your connection and try again.
        </p>
      )}
    </div>
  )
}
