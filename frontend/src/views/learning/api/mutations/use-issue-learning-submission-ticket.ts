'use client'

import { useMutation } from '@tanstack/react-query'
import { learningApi } from '../learning-api'
import type { LearningAnswer } from '../learning-types'

type Input = { openingId: string; answers: readonly LearningAnswer[] }

export function useIssueLearningSubmissionTicket() {
  return useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: ({ openingId, answers }: Input) =>
      learningApi.issueSubmissionTicket(openingId, answers),
  })
}
