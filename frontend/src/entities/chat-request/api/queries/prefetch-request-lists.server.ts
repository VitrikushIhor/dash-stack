import {
  type DehydratedState,
  QueryClient,
  dehydrate,
} from '@tanstack/react-query'
import 'server-only'
import { handleQueryError } from '@/shared/api'
import { socialServerApi } from '@/shared/api/server'
import { requestListOptions } from '../../model/request-list-options'
import { REQUEST_LIST } from '../../model/types'
import { createChatRequestApi } from '../chat-request-api'

const chatRequestServerApi = createChatRequestApi(socialServerApi)

/**
 * The first pages of both lists for hydration, because both tabs show a number. Every call has its
 * own QueryClient. A list that failed is missing in the result, and the browser reads it.
 */
export async function prefetchRequestLists(): Promise<DehydratedState> {
  const queryClient = new QueryClient()

  await Promise.all(
    Object.values(REQUEST_LIST).map(async (list) => {
      try {
        await queryClient.fetchInfiniteQuery(
          requestListOptions(list, chatRequestServerApi)
        )
      } catch (error) {
        handleQueryError(error, 'getRequests')
      }
    })
  )

  return dehydrate(queryClient)
}
