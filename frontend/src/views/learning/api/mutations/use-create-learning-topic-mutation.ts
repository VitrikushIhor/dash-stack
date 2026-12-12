'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { topicAuthoringApi } from '../topic-authoring-api'

type Result = Awaited<ReturnType<typeof topicAuthoringApi.create>>
type Options = Omit<
  UseMutationOptions<Result, Error, string>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useCreateLearningTopicMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: topicAuthoringApi.create,
    retry: false,
    gcTime: 0,
  })
}
