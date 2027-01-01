'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ROUTES } from '@/shared/config'
import { useRefreshOnLeave } from '@/shared/lib'
import {
  chatRequestKeys,
  removeRequest,
  useRequestEvents,
} from '@/entities/chat-request'
import { partnerKeys } from '@/entities/partner'

/** Keeps the lists, and what other pages remember about the people in them, up to date. */
export function useRequestChanges() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const markChanged = useRefreshOnLeave()
  const [news, setNews] = useState('')

  const reload = () =>
    void queryClient.invalidateQueries({ queryKey: chatRequestKeys.all })

  const handleChange = () => {
    // The cards in partner search still show the state from before.
    queryClient.removeQueries({ queryKey: partnerKeys.all })
    markChanged()
    reload()
  }

  useRequestEvents({
    onReceived: ({ partner }) => {
      setNews(`New request from ${partner.displayName}.`)
      handleChange()
    },
    onAccepted: ({ partner, conversationId }) => {
      toast.success(`${partner.displayName} accepted your request`, {
        action: {
          label: 'Open chat',
          onClick: () => router.push(ROUTES.chatConversation(conversationId)),
        },
      })
      handleChange()
    },
    onConnected: reload,
  })

  return {
    /** What a screen reader says about a new request */
    news,
    reload,
    handleChange,
    handleAnswered: (requestId: string) => {
      removeRequest(queryClient, requestId)
      handleChange()
    },
  }
}
