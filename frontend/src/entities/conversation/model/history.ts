import type { Message, MessagePage } from './types'

/** A part of a chat without gaps, up to the newest message that the page has read. */
export type History = {
  messages: readonly Message[]
  /** There are older messages on the server */
  hasOlder: boolean
  /** Messages from events that came before the ones in front of them */
  ahead: readonly Message[]
}

const bySeq = (one: Message, other: Message) => one.seq - other.seq

export const getNewestSeq = ({ messages }: History): number =>
  messages.at(-1)?.seq ?? 0

/** Moves waiting messages to the end as soon as nothing is missing in front of them. */
function closeGap(history: History): History {
  if (history.ahead.length === 0) return history

  const messages = [...history.messages]
  const ahead: Message[] = []
  let newest = getNewestSeq(history)

  for (const message of [...history.ahead].sort(bySeq)) {
    if (message.seq <= newest) continue
    if (message.seq === newest + 1) {
      messages.push(message)
      newest = message.seq
    } else {
      ahead.push(message)
    }
  }

  return { ...history, messages, ahead }
}

export const startHistory = (
  messages: readonly Message[],
  hasOlder: boolean
): History => ({ messages, hasOlder, ahead: [] })

/** Adds messages that the service returned for the ones after the newest: they have no gap. */
export function addNewerPage(history: History, page: MessagePage): History {
  const newest = getNewestSeq(history)
  const added = page.items.filter(({ seq }) => seq > newest)
  if (added.length === 0) return closeGap(history)

  return closeGap({ ...history, messages: [...history.messages, ...added] })
}

/** Adds a message from an event. Events can come twice and in any order. */
export function addMessage(history: History, message: Message): History {
  const isKnown =
    message.seq <= getNewestSeq(history) ||
    history.ahead.some(({ seq }) => seq === message.seq)
  if (isKnown) return history

  return closeGap({ ...history, ahead: [...history.ahead, message] })
}

/** Adds the messages just before the oldest one. Ignores a page that does not touch it. */
export function addOlderPage(
  history: History,
  { items, hasMore }: MessagePage
): History {
  const last = items.at(-1)
  if (!last) return { ...history, hasOlder: false }
  if (last.seq + 1 !== history.messages[0]?.seq) return history

  return {
    ...history,
    messages: [...items, ...history.messages],
    hasOlder: hasMore,
  }
}
