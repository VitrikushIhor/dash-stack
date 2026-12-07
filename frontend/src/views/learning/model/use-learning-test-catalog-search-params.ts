'use client'

import { useQueryStates } from 'nuqs'
import { learningTestCatalogSearchParams } from './learning-test-catalog-search-params'

export function useLearningTestCatalogSearchParams() {
  return useQueryStates(learningTestCatalogSearchParams, { shallow: false })
}
