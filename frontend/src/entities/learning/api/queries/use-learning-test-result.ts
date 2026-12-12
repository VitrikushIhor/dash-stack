'use client'

import { useQuery } from '@tanstack/react-query'
import { learningApi } from '../learning-api'
import { learningQueryKeys } from '../learning-query-keys'

export function useLearningTestResult(
  actorId: string | null,
  attemptId: string
) {
  return useQuery({
    queryKey: learningQueryKeys.result(actorId, attemptId),
    queryFn: () => learningApi.getResult(attemptId),
    enabled: actorId !== null,
    retry: false,
    refetchOnMount: 'always',
    gcTime: 0,
  })
}
