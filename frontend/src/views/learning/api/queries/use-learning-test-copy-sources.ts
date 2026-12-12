'use client'

import { useQuery } from '@tanstack/react-query'
import { type LearningTestCopySourcesQueryVariables } from '@/shared/api/learning-graphql'
import { learningQueryKeys } from '../learning-query-keys'
import { topicAuthoringApi } from '../topic-authoring-api'

export function useLearningTestCopySources(
  actorId: string | null,
  filters: LearningTestCopySourcesQueryVariables,
  enabled: boolean
) {
  return useQuery({
    queryKey: learningQueryKeys.copySources(actorId, filters),
    queryFn: () => topicAuthoringApi.searchCopySources(filters),
    enabled: actorId !== null && enabled,
    staleTime: 15_000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}
