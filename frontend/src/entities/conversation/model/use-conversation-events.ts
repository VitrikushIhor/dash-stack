'use client'

import { useEffect, useRef } from 'react'
import { CHAT_HUB_STATUS, chatHub, useChatHub } from '@/shared/api/social-chat'
import {
  CONVERSATION_EVENT,
  type ReadMark,
  messageSchema,
  readMarkSchema,
} from './conversation-events'
import type { Message } from './types'

type ConversationEventHandlers = {
  onMessage: (message: Message) => void
  onRead: (mark: ReadMark) => void
  /** After every connection: events from the time without one are lost. */
  onConnected: () => void
}

/** Keeps the hub connection open and listens to messages and read marks of all my chats. */
export function useConversationEvents(
  handlers: ConversationEventHandlers
): void {
  const status = useChatHub()
  const latest = useRef(handlers)

  // Before the other effects, so they call the handlers of this render.
  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    const stops = [
      chatHub.on(CONVERSATION_EVENT.MESSAGE_CREATED, (payload) => {
        const { data } = messageSchema.safeParse(payload)
        if (data) latest.current.onMessage(data)
      }),
      chatHub.on(CONVERSATION_EVENT.READ_UPDATED, (payload) => {
        const { data } = readMarkSchema.safeParse(payload)
        if (data) latest.current.onRead(data)
      }),
    ]

    return () => stops.forEach((stop) => stop())
  }, [])

  useEffect(() => {
    if (status === CHAT_HUB_STATUS.CONNECTED) latest.current.onConnected()
  }, [status])
}
