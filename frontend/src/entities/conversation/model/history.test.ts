import { describe, expect, it } from 'vitest'
import { addMessage, addNewerPage, addOlderPage, startHistory } from './history'
import type { Message } from './types'

const messageOf = (seq: number): Message => ({
  id: `message-${seq}`,
  conversationId: 'chat-1',
  seq,
  kind: 'TEXT',
  senderId: 'emma',
  clientMessageId: null,
  body: `Text ${seq}`,
  createdAt: '2027-01-02T10:00:00Z',
})

const messagesOf = (...seqs: number[]) => seqs.map(messageOf)
const seqsOf = ({ messages }: { messages: readonly Message[] }) =>
  messages.map(({ seq }) => seq)

describe('history', () => {
  it('should order events that come in another order', () => {
    const start = startHistory(messagesOf(4, 5), true)

    const withGap = addMessage(addMessage(start, messageOf(8)), messageOf(7))
    expect(seqsOf(withGap)).toEqual([4, 5])
    expect(withGap.ahead).toHaveLength(2)

    const complete = addMessage(withGap, messageOf(6))
    expect(seqsOf(complete)).toEqual([4, 5, 6, 7, 8])
    expect(complete.ahead).toHaveLength(0)
  })

  it.each([5, 8])('should add the message %i only once', (seq) => {
    const start = addMessage(startHistory(messagesOf(4, 5), true), messageOf(8))

    expect(addMessage(start, messageOf(seq))).toBe(start)
  })

  it('should put a page of missed messages together with events', () => {
    const start = addMessage(startHistory(messagesOf(1), false), messageOf(4))

    const complete = addNewerPage(start, {
      items: messagesOf(1, 2, 3),
      hasMore: false,
    })

    expect(seqsOf(complete)).toEqual([1, 2, 3, 4])
  })

  it('should add older messages in front of the oldest one', () => {
    const start = startHistory(messagesOf(4, 5), true)

    const result = addOlderPage(start, {
      items: messagesOf(2, 3),
      hasMore: true,
    })

    expect(seqsOf(result)).toEqual([2, 3, 4, 5])
    expect(result.hasOlder).toBe(true)
  })

  it('should ignore an older page that comes twice', () => {
    const page = { items: messagesOf(2, 3), hasMore: false }
    const result = addOlderPage(startHistory(messagesOf(4), true), page)

    expect(addOlderPage(result, page)).toBe(result)
  })

  it('should stop at an empty older page', () => {
    const result = addOlderPage(startHistory(messagesOf(4), true), {
      items: [],
      hasMore: false,
    })

    expect(result.hasOlder).toBe(false)
  })
})
