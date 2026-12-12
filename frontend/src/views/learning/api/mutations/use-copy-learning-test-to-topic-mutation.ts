'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { type LearningTestCopySnapshot } from '@/shared/api/learning-graphql'
import { topicAuthoringApi } from '../topic-authoring-api'

export type CopyLearningTestToTopicInput = {
  topicId: string
  sourceTestId: string
  sourceSnapshot: LearningTestCopySnapshot
  expectedSourceRevision: number
  expectedTopicRevision: number
  operationId: string
}

type Result = Awaited<ReturnType<typeof topicAuthoringApi.copyExercise>>
type Options = Omit<
  UseMutationOptions<Result, Error, CopyLearningTestToTopicInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useCopyLearningTestToTopicMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({
      topicId,
      sourceTestId,
      sourceSnapshot,
      expectedSourceRevision,
      expectedTopicRevision,
      operationId,
    }) =>
      topicAuthoringApi.copyExercise(
        topicId,
        sourceTestId,
        sourceSnapshot,
        expectedSourceRevision,
        expectedTopicRevision,
        operationId
      ),
    retry: false,
    gcTime: 0,
  })
}
