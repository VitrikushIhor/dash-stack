import type { GetRequestsData, RequestView } from '@/shared/api/social-api'

export type { RequestPage } from '@/shared/api/social-api'

export type ChatRequest = RequestView

export type RequestList = GetRequestsData['query']['box']

export const REQUEST_LIST = {
  INCOMING: 'incoming',
  OUTGOING: 'outgoing',
} as const satisfies Record<string, RequestList>
