'use client'

import { type RefObject } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useRequestEvents } from '@/entities/chat-request'
import {
  applyMessage,
  applyReadMark,
  reloadConversation,
  reloadConversations,
  useConversationEvents,
} from '@/entities/conversation'

type UseChatUpdatesOptions = {
  myUserId: string
  /** The chat whose end is on the screen right now */
  watchedChatId: RefObject<string | null>
}

/** Keeps the list and every loaded chat up to date while the page is open. */
export function useChatUpdates({
  myUserId,
  watchedChatId,
}: UseChatUpdatesOptions): void {
  const queryClient = useQueryClient()

  useConversationEvents({
    onMessage: (message) =>
      applyMessage(queryClient, {
        message,
        myUserId,
        isWatched: message.conversationId === watchedChatId.current,
      }),
    onRead: (mark) => applyReadMark(queryClient, mark, myUserId),
    onConnected: () => reloadConversations(queryClient),
  })
  useRequestEvents({
    onReceived: () => undefined,
    // A new chat: no message event tells about it.
    onAccepted: ({ conversationId }) =>
      void reloadConversation(queryClient, conversationId),
    onConnected: () => undefined,
  })
}
