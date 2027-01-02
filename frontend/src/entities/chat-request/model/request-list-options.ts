import { infiniteQueryOptions } from '@tanstack/react-query'
import type { ChatRequestApi } from '../api/chat-request-api'
import { chatRequestKeys } from '../api/chat-request-query-keys'
import type { RequestList } from './types'

/** The server and the browser share these options, so the browser finds the page of the server. */
export const requestListOptions = (list: RequestList, api: ChatRequestApi) =>
  infiniteQueryOptions({
    queryKey: chatRequestKeys.list(list),
    queryFn: ({ pageParam, signal }) =>
      api.getList(list, { cursor: pageParam, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
  })
