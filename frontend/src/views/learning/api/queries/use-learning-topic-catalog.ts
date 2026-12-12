'use client'

import { useQuery } from '@tanstack/react-query'
import type { LearningCatalogFilters } from '../../model/learning-catalog-search-params'
import { learningQueryKeys } from '../learning-query-keys'
import { learningTopicCatalogApi } from '../topic-catalog-api'

export function useLearningTopicCatalog(filters: LearningCatalogFilters) {
  return useQuery({
    queryKey: learningQueryKeys.topicCatalog(filters),
    queryFn: () => learningTopicCatalogApi.search(filters),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
