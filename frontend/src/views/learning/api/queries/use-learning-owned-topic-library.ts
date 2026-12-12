import { useQuery } from '@tanstack/react-query'
import type { LearningOwnedLibraryFilters } from '../../model/learning-owned-library-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningOwnedTopicLibraryApi } from '../owned-topic-library-api'

export function useLearningOwnedTopicLibrary(actorId: string, page: number) {
  const filters: LearningOwnedLibraryFilters = { page }
  return useQuery({
    queryKey: learningQueryKeys.ownedTopicLibrary(actorId, filters),
    queryFn: () => learningOwnedTopicLibraryApi.search(filters),
  })
}
