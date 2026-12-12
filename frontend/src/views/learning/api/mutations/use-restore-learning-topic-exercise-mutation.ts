'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { topicAuthoringApi } from '../topic-authoring-api'

export type RestoreLearningTopicExerciseInput = {
  topicId: string
  testId: string
  expectedRevision: number
  operationId: string
}

type Result = Awaited<ReturnType<typeof topicAuthoringApi.restoreExercise>>
type Options = Omit<
  UseMutationOptions<Result, Error, RestoreLearningTopicExerciseInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useRestoreLearningTopicExerciseMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ topicId, testId, expectedRevision, operationId }) =>
      topicAuthoringApi.restoreExercise(
        topicId,
        testId,
        expectedRevision,
        operationId
      ),
    retry: false,
    gcTime: 0,
  })
}
