import { useQuery } from '@tanstack/react-query'
import type { LearningOwnedTestLibraryFilters } from '../../model/learning-owned-test-library-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningOwnedTestLibraryApi } from '../owned-test-library-api'

export function useLearningOwnedTestLibrary(actorId: string, page: number) {
  const filters: LearningOwnedTestLibraryFilters = { page }
  return useQuery({
    queryKey: learningQueryKeys.ownedTestLibrary(actorId, filters),
    queryFn: () => learningOwnedTestLibraryApi.search(filters),
  })
}
