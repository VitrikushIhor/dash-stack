'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { topicAuthoringApi } from '../topic-authoring-api'

export type LearningTopicPublicationOperation = {
  topicId: string
  revision: number
  ticket: string
}
type Input = Omit<LearningTopicPublicationOperation, 'ticket'> & {
  ticket?: string
}
type Result = Awaited<ReturnType<typeof topicAuthoringApi.publish>>
type Options = Omit<
  UseMutationOptions<Result, Error, Input>,
  'mutationFn' | 'retry' | 'gcTime'
> & { onTicket: (operation: LearningTopicPublicationOperation) => void }

export function usePublishLearningTopicMutation({
  onTicket,
  ...options
}: Options) {
  return useMutation({
    ...options,
    mutationFn: async ({ topicId, revision, ticket }: Input) => {
      const publicationTicket =
        ticket ??
        (await topicAuthoringApi.issuePublicationTicket(topicId, revision))
          .ticket
      if (!ticket) onTicket({ topicId, revision, ticket: publicationTicket })
      return topicAuthoringApi.publish(topicId, revision, publicationTicket)
    },
    retry: false,
    gcTime: 0,
  })
}
