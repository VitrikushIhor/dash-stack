'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { type LearningTopicDeletionChoice } from '@/shared/api/learning-graphql'
import { topicAuthoringApi } from '../topic-authoring-api'

export type DeleteLearningTopicInput = {
  topicId: string
  expectedRevision: number
  choice: LearningTopicDeletionChoice
  operationId: string
}

type Result = Awaited<ReturnType<typeof topicAuthoringApi.deleteTopic>>
type Options = Omit<
  UseMutationOptions<Result, Error, DeleteLearningTopicInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useDeleteLearningTopicMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ topicId, expectedRevision, choice, operationId }) =>
      topicAuthoringApi.deleteTopic(
        topicId,
        expectedRevision,
        choice,
        operationId
      ),
    retry: false,
    gcTime: 0,
  })
}
