'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import type { LearningTopicDraftContent } from '../../model/learning-topic-content.schema'
import { topicAuthoringApi } from '../topic-authoring-api'

export type SaveLearningTopicDraftInput = {
  topicId: string
  revision: number
  content: LearningTopicDraftContent
}
type Result = Awaited<ReturnType<typeof topicAuthoringApi.saveDraft>>
type Options = Omit<
  UseMutationOptions<Result, Error, SaveLearningTopicDraftInput>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useSaveLearningTopicDraftMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: ({ topicId, revision, content }) =>
      topicAuthoringApi.saveDraft(topicId, revision, content),
    retry: false,
    gcTime: 0,
  })
}
