'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  type Partner,
  type PartnerContact,
  PartnerMainAction,
  updatePartnerContact,
} from '@/entities/partner'
import { SendRequestButton } from '@/features/chat/send-request'
import { useNewContact } from '../model/use-new-contact'

/**
 * The button for the partner profile, which comes from the server. It shows the new state by itself:
 * a refresh of the route can end seconds later, and the dialog would stay open until then.
 */
export function PartnerSendRequest(props: { partner: Partner }) {
  const queryClient = useQueryClient()
  const { partner, changeContact } = useNewContact(props.partner)

  const handleContactChange = (contact: PartnerContact) => {
    updatePartnerContact(queryClient, partner.profile.userId, contact)
    changeContact(contact)
  }

  return (
    <PartnerMainAction
      partner={partner}
      sendAction={
        <SendRequestButton
          recipient={partner.profile}
          onContactChange={handleContactChange}
        />
      }
    />
  )
}
