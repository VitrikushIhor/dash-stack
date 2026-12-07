'use client'

import { useQueryStates } from 'nuqs'
import { learningTestCopySourceSearchParams } from './learning-test-copy-source-search-params'

export function useLearningTestCopySourceSearchParams() {
  return useQueryStates(learningTestCopySourceSearchParams, {
    shallow: false,
  })
}
