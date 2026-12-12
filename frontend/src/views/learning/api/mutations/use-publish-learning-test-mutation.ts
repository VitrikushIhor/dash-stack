'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { learningApi } from '@/entities/learning'

export type LearningPublicationOperation = {
  testId: string
  revision: number
  ticket: string
}
type Input = Omit<LearningPublicationOperation, 'ticket'> & { ticket?: string }
type Result = Awaited<ReturnType<typeof learningApi.publishTest>>
type Options = Omit<
  UseMutationOptions<Result, Error, Input>,
  'mutationFn' | 'retry' | 'gcTime'
> & { onTicket: (operation: LearningPublicationOperation) => void }

export function usePublishLearningTestMutation({
  onTicket,
  ...options
}: Options) {
  return useMutation({
    ...options,
    retry: false,
    gcTime: 0,
    mutationFn: async ({ testId, revision, ticket }: Input) => {
      const operationTicket =
        ticket ??
        (await learningApi.issuePublicationTicket(testId, revision)).ticket
      if (!ticket) onTicket({ testId, revision, ticket: operationTicket })
      return learningApi.publishTest(testId, revision, operationTicket)
    },
  })
}
