'use client'

import { useRestoreFocus } from '@/shared/lib'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/shared/ui/core/alert-dialog'
import { LocalDateTime } from '@/shared/ui/local-date-time'
import {
  type ChatRequest,
  chatRequestApi,
  getNextRequestAt,
} from '@/entities/chat-request'
import { type ClosedRequest } from '../model/closed-request'
import { useAnswer } from '../model/use-answer'
import { PendingButton } from './pending-button'

const CANCEL = 'CANCEL'

type CancelRequestDialogProps = {
  request: ChatRequest
  onCancelled: () => void
  onClosed: (closed: ClosedRequest) => void
  /** I decided to keep the request */
  onKeep: () => void
}

/**
 * Lives outside the list: when the other person accepts while I decide, the request leaves the
 * list, and the dialog must not disappear under my hand.
 */
export function CancelRequestDialog({
  request,
  onCancelled,
  onClosed,
  onKeep,
}: CancelRequestDialogProps) {
  const restoreFocus = useRestoreFocus()
  const { pending, hasFailed, answer } = useAnswer<typeof CANCEL>({
    request,
    onClosed,
  })
  const { displayName } = request.partner
  const isPending = pending !== null

  return (
    <AlertDialog open onOpenChange={() => !isPending && onKeep()}>
      <AlertDialogContent className='bg-card sm:max-w-120' {...restoreFocus}>
        <AlertDialogTitle className='leading-6.5 wrap-anywhere'>
          Cancel the request to {displayName}?
        </AlertDialogTitle>
        <AlertDialogDescription className='wrap-anywhere'>
          {displayName} will no longer see it. You can write to {displayName}{' '}
          again from{' '}
          <LocalDateTime value={getNextRequestAt(request.sentAt)} roundUp />.
        </AlertDialogDescription>
        {hasFailed && (
          <p role='alert' className='text-destructive text-sm'>
            Couldn’t cancel the request. Check your connection and try again.
          </p>
        )}
        <AlertDialogFooter className='flex-row flex-wrap justify-end'>
          <AlertDialogCancel
            aria-disabled={isPending}
            className='aria-disabled:cursor-default aria-disabled:opacity-60'
          >
            Keep it
          </AlertDialogCancel>
          <PendingButton
            variant='destructive'
            isBusy={isPending}
            isPending={isPending}
            onPress={() =>
              void answer(CANCEL, chatRequestApi.cancel, onCancelled)
            }
          >
            Cancel request
          </PendingButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
