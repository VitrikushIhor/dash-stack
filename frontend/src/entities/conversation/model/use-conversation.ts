'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/shared/api'
import { conversationApi } from '../api/conversation-api'
import { conversationKeys } from '../api/conversation-query-keys'
import { mergeConversation } from './conversation'
import { findListedConversation } from './conversation-cache'
import type { Conversation } from './types'

const BAD_REQUEST_STATUS = 400

/** An unknown ID and a chat of other people look the same. The proxy refuses an ID with a slash. */
const isMissingError = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.isNotFound || error.statusCode === BAD_REQUEST_STATUS)

/** One chat. The list often has it already, so its name is on the screen at once. */
export function useConversation(id: string) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: conversationKeys.detail(id),
    queryFn: async ({ client, queryKey, signal }) => {
      const incoming = await conversationApi.getOne(id, { signal })

      return mergeConversation(
        client.getQueryData<Conversation>(queryKey),
        incoming
      )
    },
    initialData: () => findListedConversation(queryClient, id),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    networkMode: 'always',
    retry: false,
  })

  return {
    conversation: query.data,
    /** Changes with every answer of the service, also with one that brings nothing new */
    updatedAt: query.dataUpdatedAt,
    isMissing: isMissingError(query.error),
    hasFailed: query.isError && !query.data,
    reload: query.refetch,
  }
}
