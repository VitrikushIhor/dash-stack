'use client'

import { useRef } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ROUTES } from '@/shared/config'
import { learningErrorMessage } from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useCreateLearningTestMutation } from '../api/mutations/use-create-learning-test-mutation'
import { useLearningPageLifetime } from './use-learning-page-lifetime'

export function useCreateLearningTest() {
  const router = useRouter()
  const { isActive } = useLearningPageLifetime()
  const busyRef = useRef(false)
  const { authState, refetch } = useCurrentUserState()
  const mutation = useCreateLearningTestMutation({
    onSuccess: ({ testId }) => {
      if (!isActive()) return
      toast.success('Test created.')
      router.push(ROUTES.learningTestEdit(testId))
    },
    onError: (error) => {
      if (isActive())
        toast.error(learningErrorMessage(error, 'Could not create the test.'))
    },
    onSettled: () => {
      busyRef.current = false
    },
  })

  return {
    authState,
    retrySession: () => {
      void refetch()
    },
    isCreating: mutation.isPending,
    error: mutation.isError
      ? learningErrorMessage(mutation.error, 'Could not create the test.')
      : null,
    create: () => {
      if (
        authState.status !== AUTH_STATE_STATUS.AUTHENTICATED ||
        busyRef.current
      )
        return
      busyRef.current = true
      mutation.mutate()
    },
  }
}
