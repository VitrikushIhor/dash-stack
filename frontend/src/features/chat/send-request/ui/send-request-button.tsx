'use client'

import { useId } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Dialog, DialogContent, DialogTrigger } from '@/shared/ui/core/dialog'
import { isFormFailure } from '../model/send-failure'
import { useFocusNextState } from '../model/use-focus-next-state'
import {
  type UseSendRequestOptions,
  useSendRequest,
} from '../model/use-send-request'
import { RequestForm } from './request-form'
import { SendFailedMessage } from './send-failed-message'

export function SendRequestButton({
  recipient,
  onContactChange,
}: UseSendRequestOptions) {
  const descriptionId = useId()
  const rememberPlace = useFocusNextState()
  const { isOpen, isBusy, draft, failure, changeOpen, saveDraft, send } =
    useSendRequest({ recipient, onContactChange })
  const { displayName } = recipient
  const close = () => changeOpen(false)

  return (
    <Dialog open={isOpen} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          ref={rememberPlace}
          aria-label={`Send a request to ${displayName}`}
        >
          Send a request
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={descriptionId}
        className='bg-card max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-120'
      >
        {failure && !isFormFailure(failure) ? (
          <SendFailedMessage
            failure={failure}
            displayName={displayName}
            descriptionId={descriptionId}
            intro={draft}
            onClose={close}
          />
        ) : (
          <RequestForm
            displayName={displayName}
            descriptionId={descriptionId}
            draft={draft}
            failure={failure}
            isBusy={isBusy}
            onSend={send}
            onLeave={saveDraft}
            onClose={close}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
