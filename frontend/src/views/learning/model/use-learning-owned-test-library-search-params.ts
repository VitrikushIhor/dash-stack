'use client'

import { useQueryStates } from 'nuqs'
import { learningOwnedTestLibrarySearchParams } from './learning-owned-test-library-search-params'

export function useLearningOwnedTestLibrarySearchParams() {
  return useQueryStates(learningOwnedTestLibrarySearchParams, {
    shallow: false,
  })
}
