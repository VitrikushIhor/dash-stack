import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { socialApi } from '@/shared/api/social-api'
import { conversationKeys } from '../api/conversation-query-keys'
import { type History, addOlderPage, startHistory } from './history'
import { readHistory } from './read-history'
import type { Message } from './types'

const messageOf = (seq: number): Message => ({
  id: `message-${seq}`,
  conversationId: 'chat-1',
  seq,
  kind: 'TEXT',
  senderId: 'emma',
  clientMessageId: `client-${seq}`,
  body: `Text ${seq}`,
  createdAt: '2027-01-02T10:00:00Z',
})

describe('readHistory', () => {
  afterEach(() => vi.restoreAllMocks())

  it('should keep older messages that came while it caught up', async () => {
    const queryClient = new QueryClient()
    const queryKey = conversationKeys.history('chat-1')
    queryClient.setQueryData(queryKey, startHistory([messageOf(2)], true))
    vi.spyOn(socialApi, 'get').mockImplementation(async () => {
      queryClient.setQueryData<History>(
        queryKey,
        (history) =>
          history &&
          addOlderPage(history, { items: [messageOf(1)], hasMore: false })
      )

      return { items: [messageOf(3)], hasMore: false }
    })

    const { messages } = await readHistory({
      conversationId: 'chat-1',
      queryClient,
      signal: new AbortController().signal,
    })

    expect(messages.map(({ seq }) => seq)).toEqual([1, 2, 3])
  })
})
