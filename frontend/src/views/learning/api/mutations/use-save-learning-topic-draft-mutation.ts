'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import type { LearningTopicDraftContent } from '../../model/learning-topic-content.schema'
import { topicAuthoringApi } from '../topic-authoring-api'

export type SaveLearningTopicDraftInput = {
  topicId: string
  revision: number
  content: LearningTopicDraftContent
  exerciseOrder: string[]
}
type Result = Awaited<ReturnType<typeof topicAuthoringApi.saveDraft>>
type Options = Omit<
  UseMutationOptions<Result, Error, SaveLearningTopicDraftInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useSaveLearningTopicDraftMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ topicId, revision, content, exerciseOrder }) =>
      topicAuthoringApi.saveDraft(topicId, revision, content, exerciseOrder),
    retry: false,
    gcTime: 0,
  })
}
