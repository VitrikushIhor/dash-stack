import { type InfiniteData, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { socialApi } from '@/shared/api/social-api'
import { conversationKeys } from '../api/conversation-query-keys'
import {
  applyMessage,
  applyReadMark,
  reloadConversation,
} from './conversation-cache'
import type { Conversation, ConversationPage } from './types'

const CONVERSATION: Conversation = {
  id: 'chat-1',
  kind: 'DIRECT',
  title: null,
  partner: null,
  lastMessage: null,
  updatedAt: '2027-01-02T10:00:00Z',
  unreadCount: 0,
  lastReadSeq: 0,
  partnerLastReadSeq: null,
}

describe('applyMessage', () => {
  it.each([
    { isWatched: true, unreadCount: 0 },
    { isWatched: false, unreadCount: 1 },
  ])(
    'should count $unreadCount when the chat is watched: $isWatched',
    ({ isWatched, unreadCount }) => {
      const queryClient = new QueryClient()
      const pages = [{ items: [CONVERSATION], nextCursor: null }]
      queryClient.setQueryData(conversationKeys.list(), {
        pages,
        pageParams: [null],
      })

      applyMessage(queryClient, {
        message: {
          id: 'message-1',
          conversationId: 'chat-1',
          seq: 1,
          kind: 'TEXT',
          senderId: 'emma',
          clientMessageId: 'client-1',
          body: 'Hi',
          createdAt: '2027-01-02T10:01:00Z',
        },
        myUserId: 'olena',
        isWatched,
      })

      expect(
        queryClient.getQueryData<InfiniteData<ConversationPage>>(
          conversationKeys.list()
        )?.pages[0].items[0].unreadCount
      ).toBe(unreadCount)
    }
  )
})

describe('applyReadMark', () => {
  it('should keep the greatest mark of the partner', () => {
    const queryClient = new QueryClient()
    const queryKey = conversationKeys.detail('chat-1')
    queryClient.setQueryData(queryKey, CONVERSATION)
    const applyMark = (seq: number) =>
      applyReadMark(
        queryClient,
        { conversationId: 'chat-1', userId: 'emma', seq },
        'olena'
      )

    applyMark(5)
    applyMark(3)

    expect(queryClient.getQueryData(queryKey)).toEqual({
      ...CONVERSATION,
      partnerLastReadSeq: 5,
    })
  })
})

describe('reloadConversation', () => {
  afterEach(() => vi.restoreAllMocks())

  async function reloadInto(incoming: Conversation) {
    const queryClient = new QueryClient()
    const list: InfiniteData<ConversationPage> = {
      pages: [{ items: [CONVERSATION], nextCursor: 'next' }],
      pageParams: [null],
    }
    queryClient.setQueryData(conversationKeys.list(), list)
    vi.spyOn(socialApi, 'get').mockResolvedValue(incoming)
    await reloadConversation(queryClient, incoming.id)

    return queryClient
      .getQueryData<typeof list>(conversationKeys.list())
      ?.pages.flatMap(({ items }) => items.map(({ id }) => id))
  }

  it('should add a newer chat once', async () => {
    const updatedAt = '2027-01-02T11:00:00Z'

    await expect(
      reloadInto({ ...CONVERSATION, id: 'chat-2', updatedAt })
    ).resolves.toEqual(['chat-2', 'chat-1'])
    await expect(reloadInto({ ...CONVERSATION, updatedAt })).resolves.toEqual([
      'chat-1',
    ])
  })

  it('should leave an older chat to its own page', async () => {
    const updatedAt = '2027-01-01T10:00:00Z'

    await expect(
      reloadInto({ ...CONVERSATION, id: 'chat-2', updatedAt })
    ).resolves.toEqual(['chat-1'])
  })
})
