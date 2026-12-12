'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { learningApi } from '@/entities/learning'

type Result = Awaited<ReturnType<typeof learningApi.latestResult>>
type Options = Omit<
  UseMutationOptions<Result, Error, void>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useLatestLearningResultMutation(
  testId: string,
  options: Options = {}
) {
  return useMutation({
    ...options,
    mutationFn: () => learningApi.latestResult(testId),
    retry: false,
    gcTime: 0,
  })
}
