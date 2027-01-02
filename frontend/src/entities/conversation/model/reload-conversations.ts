import type { QueryClient } from '@tanstack/react-query'
import { reloadQueries } from '@/shared/api'
import { conversationKeys } from '../api/conversation-query-keys'

/** Reads the list and the open chat again, and the messages that are missing in it. */
export function reloadConversations(queryClient: QueryClient): void {
  reloadQueries(queryClient, conversationKeys.all)
}
