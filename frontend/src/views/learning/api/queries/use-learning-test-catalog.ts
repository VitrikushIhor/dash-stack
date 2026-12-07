'use client'

import { useQuery } from '@tanstack/react-query'
import type { LearningTestCatalogFilters } from '../../model/learning-test-catalog-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningTestCatalogApi } from '../test-catalog-api'

export function useLearningTestCatalog(filters: LearningTestCatalogFilters) {
  return useQuery({
    queryKey: learningQueryKeys.testCatalog(filters),
    queryFn: () => learningTestCatalogApi.search(filters),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
