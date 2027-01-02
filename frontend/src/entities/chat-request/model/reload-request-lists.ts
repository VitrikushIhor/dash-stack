import type { QueryClient } from '@tanstack/react-query'
import { reloadQueries } from '@/shared/api'
import { chatRequestKeys } from '../api/chat-request-query-keys'

/** Reads the lists again. A next page that is on its way comes first, or it would be lost. */
export function reloadRequestLists(queryClient: QueryClient): void {
  reloadQueries(queryClient, chatRequestKeys.all)
}
