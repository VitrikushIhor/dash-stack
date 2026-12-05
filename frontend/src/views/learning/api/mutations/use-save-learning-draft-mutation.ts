'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import type { LearningDraft } from '../../model/learning-content'
import { learningApi } from '../learning-api'

export type SaveLearningDraftInput = {
  testId: string
  revision: number
  snapshot: LearningDraft
}
type Result = Awaited<ReturnType<typeof learningApi.saveDraft>>
type Options = Omit<
  UseMutationOptions<Result, Error, SaveLearningDraftInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useSaveLearningDraftMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ testId, revision, snapshot }: SaveLearningDraftInput) =>
      learningApi.saveDraft(testId, revision, snapshot),
    retry: false,
    gcTime: 0,
  })
}
