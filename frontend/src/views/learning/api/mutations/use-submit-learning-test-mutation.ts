'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { learningApi } from '../learning-api'
import type { LearningAnswer } from '../learning-types'

export type LearningSubmissionOperation = {
  openingId: string
  openingCapability: string | null
  ticket: string
  answers: readonly LearningAnswer[]
}
type Result = Awaited<ReturnType<typeof learningApi.submitTest>>
type Options = Omit<
  UseMutationOptions<Result, Error, LearningSubmissionOperation>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useSubmitLearningTestMutation(options: Options = {}) {
  return useMutation({
    ...options,
    retry: false,
    gcTime: 0,
    mutationFn: (snapshot: LearningSubmissionOperation) =>
      learningApi.submitTest(
        snapshot.openingId,
        snapshot.ticket,
        snapshot.answers,
        snapshot.openingCapability ?? undefined
      ),
  })
}
