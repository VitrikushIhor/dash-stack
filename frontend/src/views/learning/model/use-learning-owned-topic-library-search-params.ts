'use client'

import { useQueryStates } from 'nuqs'
import { learningOwnedTopicLibrarySearchParams } from './learning-owned-topic-library-search-params'

export function useLearningOwnedTopicLibrarySearchParams() {
  return useQueryStates(learningOwnedTopicLibrarySearchParams, {
    shallow: false,
  })
}
