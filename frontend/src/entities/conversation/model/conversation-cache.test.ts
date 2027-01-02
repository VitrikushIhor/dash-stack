import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { conversationKeys } from '../api/conversation-query-keys'
import { applyReadMark } from './conversation-cache'
import type { Conversation } from './types'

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
