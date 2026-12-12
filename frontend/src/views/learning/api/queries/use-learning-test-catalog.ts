'use client'

import { useQuery } from '@tanstack/react-query'
import type { LearningCatalogFilters } from '../../model/learning-catalog-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningTestCatalogApi } from '../test-catalog-api'

export function useLearningTestCatalog(filters: LearningCatalogFilters) {
  return useQuery({
    queryKey: learningQueryKeys.testCatalog(filters),
    queryFn: () => learningTestCatalogApi.search(filters),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
