import {
  type GetConversationData,
  type GetConversationsData,
  type GetMessagesData,
  socialApi,
} from '@/shared/api/social-api'
import type {
  Conversation,
  ConversationPage,
  MessagePage,
} from '../model/types'

const CONVERSATIONS_PATH: GetConversationsData['url'] = '/v1/conversations'

const getPath = (
  url: (GetConversationData | GetMessagesData)['url'],
  id: string
) => url.replace('{id}', encodeURIComponent(id))

type ReadOptions = { signal?: AbortSignal }

/** Nothing about chats is read on the server, so this API is only for the browser. */
export const conversationApi = {
  getList: ({
    cursor,
    signal,
  }: ReadOptions & { cursor: string | null }): Promise<ConversationPage> => {
    const params: GetConversationsData['query'] = {
      cursor: cursor ?? undefined,
    }

    return socialApi.get<ConversationPage>(CONVERSATIONS_PATH, {
      params,
      signal,
      cache: 'no-store',
    })
  },
  getOne: (id: string, { signal }: ReadOptions = {}): Promise<Conversation> =>
    socialApi.get<Conversation>(getPath('/v1/conversations/{id}', id), {
      signal,
      cache: 'no-store',
    }),
  getMessages: (
    id: string,
    {
      signal,
      ...params
    }: ReadOptions & NonNullable<GetMessagesData['query']> = {}
  ): Promise<MessagePage> =>
    socialApi.get<MessagePage>(getPath('/v1/conversations/{id}/messages', id), {
      params,
      signal,
      cache: 'no-store',
    }),
}
