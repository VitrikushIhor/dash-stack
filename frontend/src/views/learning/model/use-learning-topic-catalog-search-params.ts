'use client'

import { useQueryStates } from 'nuqs'
import { learningTopicCatalogSearchParams } from './learning-topic-catalog-search-params'

export function useLearningTopicCatalogSearchParams() {
  return useQueryStates(learningTopicCatalogSearchParams, { shallow: false })
}
