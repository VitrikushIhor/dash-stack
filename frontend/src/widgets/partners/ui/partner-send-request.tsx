'use client'

import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import {
  type Partner,
  type PartnerContact,
  updatePartnerContact,
} from '@/entities/partner'
import { SendRequestButton } from '@/features/chat/send-request'

type PartnerSendRequestProps = {
  profile: Pick<Partner['profile'], 'userId' | 'displayName'>
}

/** The button for the partner profile, which comes from the server. */
export function PartnerSendRequest({ profile }: PartnerSendRequestProps) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const handleContactChange = (contact: PartnerContact) => {
    updatePartnerContact(queryClient, profile.userId, contact)
    router.refresh()
  }

  return (
    <SendRequestButton
      recipient={profile}
      onContactChange={handleContactChange}
    />
  )
}
