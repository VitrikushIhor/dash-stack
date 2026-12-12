'use client'

import { useQueryStates } from 'nuqs'
import { learningOwnedLibrarySearchParams } from './learning-owned-library-search-params'

export function useLearningOwnedLibrarySearchParams() {
  return useQueryStates(learningOwnedLibrarySearchParams, {
    shallow: false,
  })
}
