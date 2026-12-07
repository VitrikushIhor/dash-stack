import { useQuery } from '@tanstack/react-query'
import type { LearningTestCopySourceFilters } from '../../model/learning-test-copy-source-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningTestCopySourceApi } from '../test-copy-source-api'

export function useLearningTestCopySources(
  actorId: string,
  filters: LearningTestCopySourceFilters
) {
  return useQuery({
    queryKey: learningQueryKeys.testCopySources(actorId, filters),
    queryFn: () => learningTestCopySourceApi.search(filters),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
