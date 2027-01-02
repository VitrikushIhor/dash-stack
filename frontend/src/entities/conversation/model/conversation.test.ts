import { describe, expect, it } from 'vitest'
import { byLatestChange, mergeConversation, withMessage } from './conversation'
import type { Conversation, Message } from './types'

const messageOf = (seq: number): Message => ({
  id: `message-${seq}`,
  conversationId: 'chat-1',
  seq,
  kind: 'TEXT',
  senderId: 'emma',
  clientMessageId: null,
  body: `Text ${seq}`,
  createdAt: `2027-01-02T10:0${seq}:00Z`,
})

const conversationOf = (
  lastSeq: number,
  changes: Partial<Conversation> = {}
): Conversation => ({
  id: 'chat-1',
  kind: 'DIRECT',
  title: null,
  partner: null,
  lastMessage: messageOf(lastSeq),
  updatedAt: messageOf(lastSeq).createdAt,
  unreadCount: 0,
  lastReadSeq: 0,
  partnerLastReadSeq: 0,
  ...changes,
})

describe('mergeConversation', () => {
  it('should not go back to an answer that is older than an event', () => {
    const known = conversationOf(5, {
      unreadCount: 2,
      lastReadSeq: 3,
      partnerLastReadSeq: 4,
    })
    const incoming = conversationOf(4, {
      unreadCount: 1,
      lastReadSeq: 2,
      partnerLastReadSeq: 1,
    })

    expect(mergeConversation(known, incoming)).toEqual(known)
  })

  it('should take everything from a newer answer', () => {
    const incoming = conversationOf(6, { unreadCount: 1, lastReadSeq: 5 })

    expect(
      mergeConversation(conversationOf(5, { unreadCount: 2 }), incoming)
    ).toEqual(incoming)
  })
})

describe('withMessage', () => {
  it('should stop counting at 100', () => {
    const chat = conversationOf(4, { unreadCount: 100 })

    expect(withMessage(chat, messageOf(5), true).unreadCount).toBe(100)
  })

  it('should count a message only once', () => {
    const chat = withMessage(conversationOf(4), messageOf(5), true)

    expect(withMessage(chat, messageOf(5), true)).toBe(chat)
  })
})

describe('byLatestChange', () => {
  it('should compare times with a different number of digits', () => {
    const whole = conversationOf(1, { updatedAt: '2027-01-02T10:00:00Z' })
    const later = conversationOf(1, { updatedAt: '2027-01-02T10:00:00.5Z' })

    expect([whole, later].sort(byLatestChange)).toEqual([later, whole])
  })
})
