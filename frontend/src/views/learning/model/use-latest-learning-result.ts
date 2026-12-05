'use client'

import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useLatestLearningResultMutation } from '../api/mutations/use-latest-learning-result-mutation'
import { isLearningAccessDenied, learningErrorMessage } from './learning-errors'

export function useLatestLearningResult(
  testId: string,
  isActive: () => boolean
) {
  const router = useRouter()
  const mutation = useLatestLearningResultMutation(testId, {
    onError: (error) => {
      if (isActive()) toast.error(learningErrorMessage(error))
    },
    onSuccess: (latest) => {
      if (isActive() && !latest)
        toast.info('You do not have a saved result for this test yet.')
      if (isActive() && latest)
        router.push(
          `/learning/results/${latest.attemptId}?testId=${encodeURIComponent(testId)}`
        )
    },
  })
  return {
    load: mutation.mutate,
    isLoading: mutation.isPending,
    error: mutation.isError
      ? learningErrorMessage(mutation.error)
      : mutation.isSuccess && !mutation.data
        ? 'You do not have a saved result for this test yet.'
        : null,
    accessDenied: isLearningAccessDenied(mutation.error),
  }
}
