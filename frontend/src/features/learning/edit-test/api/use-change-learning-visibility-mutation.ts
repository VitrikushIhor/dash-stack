'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { type LearningTestVisibility } from '@/shared/api/learning-graphql'
import { learningApi } from '@/entities/learning'

export type LearningVisibilityOperation = {
  testId: string
  revision: number
  visibility: LearningTestVisibility
  ticket: string
}
type Input = Omit<LearningVisibilityOperation, 'ticket'> & { ticket?: string }
type Result = Awaited<ReturnType<typeof learningApi.changeVisibility>>
type Options = Omit<
  UseMutationOptions<Result, Error, Input>,
  'mutationFn' | 'retry' | 'gcTime'
> & { onTicket: (operation: LearningVisibilityOperation) => void }

export function useChangeLearningVisibilityMutation({
  onTicket,
  ...options
}: Options) {
  return useMutation({
    ...options,
    retry: false,
    gcTime: 0,
    mutationFn: async ({ testId, revision, visibility, ticket }: Input) => {
      const operationTicket =
        ticket ??
        (await learningApi.issueVisibilityTicket(testId, revision, visibility))
          .ticket
      if (!ticket)
        onTicket({ testId, revision, visibility, ticket: operationTicket })
      return learningApi.changeVisibility(
        testId,
        revision,
        visibility,
        operationTicket
      )
    },
  })
}
