'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { type LearningTestVisibility } from '@/shared/api/learning-graphql'
import { topicAuthoringApi } from '../topic-authoring-api'

export type LearningTopicVisibilityOperation = {
  topicId: string
  accessRevision: number
  visibility: LearningTestVisibility
  ticket: string
}
type Input = Omit<LearningTopicVisibilityOperation, 'ticket'> & {
  ticket?: string
}
type Result = Awaited<ReturnType<typeof topicAuthoringApi.changeVisibility>>
type Options = Omit<
  UseMutationOptions<Result, Error, Input>,
  'mutationFn' | 'retry' | 'gcTime'
> & { onTicket: (operation: LearningTopicVisibilityOperation) => void }

export function useChangeLearningTopicVisibilityMutation({
  onTicket,
  ...options
}: Options) {
  return useMutation({
    ...options,
    retry: false,
    gcTime: 0,
    mutationFn: async ({
      topicId,
      accessRevision,
      visibility,
      ticket,
    }: Input) => {
      const operationTicket =
        ticket ??
        (
          await topicAuthoringApi.issueVisibilityTicket(
            topicId,
            accessRevision,
            visibility
          )
        ).ticket
      if (!ticket)
        onTicket({
          topicId,
          accessRevision,
          visibility,
          ticket: operationTicket,
        })
      return topicAuthoringApi.changeVisibility(
        topicId,
        accessRevision,
        visibility,
        operationTicket
      )
    },
  })
}
