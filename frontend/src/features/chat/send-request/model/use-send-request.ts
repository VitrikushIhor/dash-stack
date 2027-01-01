'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/shared/api'
import { type SendChatRequest } from '@/shared/api/social-api'
import { chatRequestApi } from '@/entities/chat-request'
import {
  type Partner,
  type PartnerContact,
  partnerApi,
} from '@/entities/partner'
import {
  type SendFailure,
  isContactOutdated,
  toSendFailure,
} from './send-failure'

const INTRO_FIELD: keyof SendChatRequest = 'intro'

export type Recipient = Pick<Partner['profile'], 'userId' | 'displayName'>

export type UseSendRequestOptions = {
  recipient: Recipient
  /** Shows the new state in place of the button */
  onContactChange: (contact: PartnerContact) => void
}

async function readContact(
  error: unknown,
  userId: string
): Promise<PartnerContact | null> {
  if (!isContactOutdated(error)) return null

  return partnerApi.getOne(userId).catch(() => null)
}

function findIntroReason(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined

  return error.fieldErrors.find(({ field }) => field === INTRO_FIELD)?.reason
}

/** The dialog of one person: whether it is open, and what came out of sending. */
export function useSendRequest({
  recipient: { userId, displayName },
  onContactChange,
}: UseSendRequestOptions) {
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isLeaving, startLeaving] = useTransition()
  const [failure, setFailure] = useState<SendFailure | null>(null)
  // Waits until the dialog closes, because the new state removes the button and the dialog with it.
  const [newContact, setNewContact] = useState<PartnerContact | null>(null)

  const isBusy = isSending || isLeaving

  const leave = (contact: PartnerContact) =>
    startLeaving(() => {
      onContactChange(contact)
      setIsOpen(false)
    })

  const changeOpen = (open: boolean) => {
    if (isBusy) return
    if (!open && newContact) return leave(newContact)

    setFailure(null)
    setNewContact(null)
    setIsOpen(open)
  }

  /** Returns why the service does not accept the text; every other failure is in `failure`. */
  const send = async (intro: string): Promise<string | undefined> => {
    setFailure(null)
    setIsSending(true)
    try {
      const request = await chatRequestApi.send({ recipientId: userId, intro })

      toast.success('Request sent', {
        description: `The chat opens when ${displayName} accepts.`,
      })
      leave({ request, conversationId: null, nextRequestAt: null })
    } catch (error) {
      // The client of social-chat already opens the sign-in page.
      if (error instanceof ApiError && error.isUnauthorized) return
      const introReason = findIntroReason(error)
      if (introReason) return introReason

      const contact = await readContact(error, userId)
      setNewContact(contact)
      setFailure(toSendFailure(error, contact))
    } finally {
      setIsSending(false)
    }
  }

  return {
    isOpen,
    isBusy,
    draft,
    failure,
    changeOpen,
    saveDraft: setDraft,
    send,
  }
}
