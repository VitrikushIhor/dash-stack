'use client'

import { useQueryStates } from 'nuqs'
import { learningCatalogSearchParams } from './learning-catalog-search-params'

export function useLearningCatalogSearchParams() {
  return useQueryStates(learningCatalogSearchParams, { shallow: false })
}
