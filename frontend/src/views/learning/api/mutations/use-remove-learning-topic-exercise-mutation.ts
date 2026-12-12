'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { type LearningTopicExerciseRemovalChoice } from '@/shared/api/learning-graphql'
import { topicAuthoringApi } from '../topic-authoring-api'

export type RemoveLearningTopicExerciseInput = {
  topicId: string
  testId: string
  expectedRevision: number
  choice: LearningTopicExerciseRemovalChoice
  operationId: string
}

type Result = Awaited<ReturnType<typeof topicAuthoringApi.removeExercise>>
type Options = Omit<
  UseMutationOptions<Result, Error, RemoveLearningTopicExerciseInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useRemoveLearningTopicExerciseMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ topicId, testId, expectedRevision, choice, operationId }) =>
      topicAuthoringApi.removeExercise(
        topicId,
        testId,
        expectedRevision,
        choice,
        operationId
      ),
    retry: false,
    gcTime: 0,
  })
}
