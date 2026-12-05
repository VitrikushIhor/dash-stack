'use client'

import { useQuery } from '@tanstack/react-query'
import { learningApi } from '../learning-api'
import { learningQueryKeys } from '../learning-query-keys'

export function useLearningTestDraft(actorId: string | null, testId: string) {
  return useQuery({
    queryKey: learningQueryKeys.draft(actorId, testId),
    queryFn: () => learningApi.getDraft(testId),
    enabled: actorId !== null,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}
