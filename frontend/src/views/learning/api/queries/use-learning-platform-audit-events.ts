'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { LearningApiError, learningApi } from '../learning-api'
import { learningQueryKeys } from '../learning-query-keys'

export function useLearningPlatformAuditEvents(
  actorId: string | null,
  enabled: boolean,
  onAccessRevoked: (code: 'FORBIDDEN' | 'UNAUTHORIZED') => void
) {
  return useInfiniteQuery({
    queryKey: learningQueryKeys.platformAuditEvents(actorId),
    queryFn: async ({ pageParam }) => {
      try {
        return await learningApi.listPlatformAuditEvents({
          first: 50,
          after: pageParam,
        })
      } catch (error: unknown) {
        if (
          error instanceof LearningApiError &&
          (error.code === 'FORBIDDEN' || error.code === 'UNAUTHORIZED')
        ) {
          onAccessRevoked(error.code)
        }
        throw error
      }
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) =>
      page.hasNextPage ? (page.endCursor ?? undefined) : undefined,
    enabled: actorId !== null && enabled,
    retry: false,
    refetchOnMount: 'always',
    gcTime: 0,
  })
}
