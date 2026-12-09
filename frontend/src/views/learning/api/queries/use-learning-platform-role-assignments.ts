'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { LearningApiError } from '../graphql-client'
import { learningQueryKeys } from '../learning-query-keys'
import { platformRoleManagementApi } from '../platform-role-management-api'

export function useLearningPlatformRoleAssignments(
  actorId: string,
  enabled: boolean,
  onAccessRevoked: (code: 'FORBIDDEN' | 'UNAUTHORIZED') => void
) {
  return useInfiniteQuery({
    queryKey: learningQueryKeys.platformRoleAssignments(actorId),
    queryFn: async ({ pageParam }) => {
      try {
        return await platformRoleManagementApi.list({
          first: 50,
          afterUserId: pageParam,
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
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? lastPage.endCursor : undefined,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: false,
    enabled,
  })
}
