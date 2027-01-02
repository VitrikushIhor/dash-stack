'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  type Conversation,
  applyReadMark,
  applySeenMessages,
} from '@/entities/conversation'
import { markRead } from '../api/mark-read'

const MIN_INTERVAL_MS = 1_000

type UseMarkReadOptions = {
  conversation: Conversation
  /** When the page got the chat from the service or from an event */
  updatedAt: number
  myUserId: string
}

/**
 * Marks messages as read when they have been on the screen: call the returned function with the
 * greatest `seq` that the person sees. It sends at most one mark a second, the last one always.
 *
 * Only an answer of the service counts as saved. A call can be lost with the connection, so every
 * time when the chat is read again, also after every connection, its mark is compared with what the
 * person has seen.
 */
export function useMarkRead({
  conversation: { id, lastReadSeq },
  updatedAt,
  myUserId,
}: UseMarkReadOptions): (seq: number) => void {
  const queryClient = useQueryClient()
  const savedSeq = useRef(lastReadSeq)
  const seenSeq = useRef(0)
  const sentAt = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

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

  const schedule = useCallback(() => {
    if (seenSeq.current <= savedSeq.current) return

    timer.current ??= setTimeout(
      () => void send(),
      Math.max(sentAt.current + MIN_INTERVAL_MS - Date.now(), 0)
    )
  }, [send])

  useEffect(() => {
    savedSeq.current = Math.max(savedSeq.current, lastReadSeq)
    schedule()
  }, [lastReadSeq, updatedAt, schedule])

  useEffect(
    () => () => {
      void send()
      // A message that came just before the person left was not counted, and it was not read.
      applySeenMessages(queryClient, {
        conversationId: id,
        userId: myUserId,
        seq: Math.max(seenSeq.current, savedSeq.current),
      })
    },
    [id, myUserId, queryClient, send]
  )

  return useCallback(
    (seq) => {
      if (seq <= Math.max(seenSeq.current, savedSeq.current)) return

      seenSeq.current = seq
      applySeenMessages(queryClient, {
        conversationId: id,
        userId: myUserId,
        seq,
      })
      schedule()
    },
    [id, myUserId, queryClient, schedule]
  )
}
