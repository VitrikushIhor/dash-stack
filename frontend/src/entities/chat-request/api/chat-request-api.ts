import { type HttpClient } from '@/shared/api'
import {
  type AcceptRequestData,
  type CancelRequestData,
  type DeclineRequestData,
  type GetRequestsData,
  type OpenedChat,
  type SendChatRequest,
  type SendRequestData,
  socialApi,
} from '@/shared/api/social-api'
import type { ChatRequest, RequestList, RequestPage } from '../model/types'

const REQUESTS_PATH: GetRequestsData['url'] & SendRequestData['url'] =
  '/v1/requests'

type AnswerUrl = (
  AcceptRequestData | DeclineRequestData | CancelRequestData
)['url']

const getAnswerPath = (url: AnswerUrl, id: string) =>
  url.replace('{id}', encodeURIComponent(id))

type ListOptions = {
  cursor: string | null
  signal?: AbortSignal
}

export const createChatRequestApi = (client: HttpClient) => ({
  getList: (
    box: RequestList,
    { cursor, signal }: ListOptions
  ): Promise<RequestPage> => {
    const params: GetRequestsData['query'] = {
      box,
      cursor: cursor ?? undefined,
    }

    return client.get<RequestPage>(REQUESTS_PATH, {
      params,
      signal,
      cache: 'no-store',
    })
  },
  send: (request: SendChatRequest): Promise<ChatRequest> =>
    client.post<ChatRequest, SendChatRequest>(REQUESTS_PATH, request),
  accept: (id: string): Promise<OpenedChat> =>
    client.post<OpenedChat>(getAnswerPath('/v1/requests/{id}/accept', id)),
  decline: (id: string): Promise<void> =>
    client.post<void>(getAnswerPath('/v1/requests/{id}/decline', id)),
  cancel: (id: string): Promise<void> =>
    client.post<void>(getAnswerPath('/v1/requests/{id}/cancel', id)),
})

export type ChatRequestApi = ReturnType<typeof createChatRequestApi>

export const chatRequestApi = createChatRequestApi(socialApi)
