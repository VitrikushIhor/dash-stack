'use client'

import { type UseMutationOptions, useMutation } from '@tanstack/react-query'
import { learningApi } from '@/entities/learning'

type Result = Awaited<ReturnType<typeof learningApi.createTest>>
type Options = Omit<
  UseMutationOptions<Result, Error, void>,
  'mutationFn' | 'retry' | 'gcTime'
>

export function useCreateLearningTestMutation(options: Options = {}) {
  return useMutation({
    ...options,
    mutationFn: learningApi.createTest,
    retry: false,
    gcTime: 0,
  })
}
