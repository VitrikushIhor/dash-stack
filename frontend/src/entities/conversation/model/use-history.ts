'use client'

import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { conversationApi } from '../api/conversation-api'
import { conversationKeys } from '../api/conversation-query-keys'
import { type History, addOlderPage } from './history'
import { readHistory } from './read-history'

/** Missed messages are not on the screen and nobody sees that, so reading them is repeated. */
const MAX_CATCH_UP_RETRIES = 3

/**
 * Messages of a chat. Reading again, on focus or after a connection, brings only the missed ones.
 * Older pages are added by `loadOlder`.
 */
export function useHistory(conversationId: string) {
  const queryClient = useQueryClient()
  const queryKey = conversationKeys.history(conversationId)
  const getHistory = () => queryClient.getQueryData<History>(queryKey)

  const query = useQuery({
    queryKey,
    queryFn: ({ client, signal }) =>
      readHistory({ conversationId, queryClient: client, signal }),
    // Comparing thousands of messages after every event costs more than it saves.
    structuralSharing: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    networkMode: 'always',
    retry: (failureCount) =>
      getHistory() !== undefined && failureCount < MAX_CATCH_UP_RETRIES,
  })

  // Several scroll events come before the next render, and each of them asks for the page.
  const isReadingOlder = useRef(false)
  const older = useMutation({
    mutationFn: async (waitUntilStill: () => Promise<void>) => {
      const oldest = getHistory()?.messages[0]
      if (!oldest) return

      const page = await conversationApi.getMessages(conversationId, {
        beforeSeq: oldest.seq,
      })
      await waitUntilStill()
      queryClient.setQueryData<History>(
        queryKey,
        (history) => history && addOlderPage(history, page)
      )
    },
    networkMode: 'always',
    // The chat shows the failure by itself.
    onError: () => undefined,
    onSettled: () => {
      isReadingOlder.current = false
    },
  })

  return {
    history: query.data,
    hasFailed: query.isError && !query.data,
    /** Everything up to the newest message is read */
    isUpToDate: query.isSuccess && !query.isFetching,
    isLoadingOlder: older.isPending,
    hasOlderFailed: older.isError,
    reload: query.refetch,
    /** The page waits for the function: see `useStillArea` of the chat screen */
    loadOlder: (waitUntilStill: () => Promise<void>) => {
      if (isReadingOlder.current) return

      isReadingOlder.current = true
      older.mutate(waitUntilStill)
    },
  }
}
