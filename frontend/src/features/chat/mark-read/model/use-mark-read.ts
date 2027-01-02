'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CHAT_HUB_STATUS, chatHub } from '@/shared/api/social-chat'
import {
  type Conversation,
  applyReadMark,
  applySeenMessages,
} from '@/entities/conversation'
import { markRead } from '../api/mark-read'

const MIN_INTERVAL_MS = 1_000

type UseMarkReadOptions = {
  conversation: Conversation
  myUserId: string
}

/**
 * Marks messages as read when they have been on the screen: call the returned function with the
 * greatest `seq` that the person sees. It sends at most one mark a second, the last one always. A
 * mark that was not saved is sent after the next connection or with the next one.
 */
export function useMarkRead({
  conversation: { id, lastReadSeq },
  myUserId,
}: UseMarkReadOptions): (seq: number) => void {
  const queryClient = useQueryClient()
  const savedSeq = useRef(lastReadSeq)
  const seenSeq = useRef(0)
  const sentAt = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    savedSeq.current = Math.max(savedSeq.current, lastReadSeq)
  }, [lastReadSeq])

  const send = useCallback(async () => {
    clearTimeout(timer.current)
    timer.current = undefined
    if (seenSeq.current <= savedSeq.current) return

    sentAt.current = Date.now()
    const saved = await markRead(id, seenSeq.current)
    if (saved === null) return

    savedSeq.current = Math.max(savedSeq.current, saved)
    applyReadMark(
      queryClient,
      { conversationId: id, userId: myUserId, seq: saved },
      myUserId
    )
  }, [id, myUserId, queryClient])

  useEffect(() => {
    const stop = chatHub.subscribeToStatus(() => {
      if (chatHub.getStatus() === CHAT_HUB_STATUS.CONNECTED) void send()
    })

    return () => {
      stop()
      void send()
    }
  }, [send])

  return useCallback(
    (seq) => {
      if (seq <= Math.max(seenSeq.current, savedSeq.current)) return

      seenSeq.current = seq
      applySeenMessages(queryClient, {
        conversationId: id,
        userId: myUserId,
        seq,
      })
      timer.current ??= setTimeout(
        () => void send(),
        Math.max(sentAt.current + MIN_INTERVAL_MS - Date.now(), 0)
      )
    },
    [id, myUserId, queryClient, send]
  )
}
