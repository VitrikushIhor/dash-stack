'use client'

import { useState } from 'react'
import {
  type Conversation,
  type History,
  getNewestSeq,
  isFromAnother,
} from '@/entities/conversation'
import {
  getConversationName,
  getMessageText,
  shorten,
} from './conversation-text'

/** More messages at once, such as after a lost connection, are only counted. */
const MAX_READ_ALOUD = 3

type MessageNews = { id: string; text: string }

type UseMessageNewsOptions = {
  conversation: Conversation
  history: History | undefined
  myUserId: string
  isUpToDate: boolean
}

/**
 * What a screen reader says about messages that arrive while the chat is open. The history itself
 * is silent, because scrolling adds and removes its messages all the time.
 */
export function useMessageNews({
  conversation,
  history,
  myUserId,
  isUpToDate,
}: UseMessageNewsOptions): readonly MessageNews[] {
  const newestSeq = history && isUpToDate ? getNewestSeq(history) : null
  const [toldSeq, setToldSeq] = useState<number | null>(null)
  const [news, setNews] = useState<readonly MessageNews[]>([])

  if (history && newestSeq !== null && newestSeq !== toldSeq) {
    setToldSeq(newestSeq)
    // What was there when the chat opened is not news.
    if (toldSeq !== null) {
      const arrived = history.messages.filter(
        (message) => message.seq > toldSeq && isFromAnother(message, myUserId)
      )
      if (arrived.length > 0) setNews(describe(arrived, conversation))
    }
  }

  return news
}

function describe(
  messages: History['messages'],
  conversation: Conversation
): MessageNews[] {
  const name = getConversationName(conversation)
  if (messages.length > MAX_READ_ALOUD) {
    return [
      {
        id: messages[messages.length - 1].id,
        text: `${messages.length} new messages from ${name}`,
      },
    ]
  }

  return messages.map((message) => ({
    id: message.id,
    text: `${name}: ${shorten(getMessageText(message))}`,
  }))
}
