'use client'

import { useEffect } from 'react'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningApiError } from '../api/learning-api'
import { useLearningTestResult } from '../api/queries/use-learning-test-result'
import { useLearningExpiry } from './use-learning-expiry'

export function useLearningResult(attemptId: string) {
  const { authState, refetch: refetchSession } = useCurrentUserState()
  const actorId =
    authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? authState.user.id
      : null
  const query = useLearningTestResult(actorId, attemptId)
  const deadlineReached = useLearningExpiry(query.data?.expiresAt)
  const { refetch } = query
  useEffect(() => {
    if (actorId === null) return
    const recheckResult = (event: PageTransitionEvent) => {
      if (event.persisted) void refetch()
    }
    window.addEventListener('pageshow', recheckResult)
    return () => window.removeEventListener('pageshow', recheckResult)
  }, [actorId, refetch])

  const expired =
    deadlineReached ||
    (query.error instanceof LearningApiError &&
      /expired/iu.test(query.error.message))
  return {
    authState,
    retrySession: () => {
      void refetchSession()
    },
    result: query.data,
    isLoading: query.isPending || query.isFetching,
    isUnavailable: query.isError || expired,
    expired,
    error: query.error,
    retry: () => {
      void refetch()
    },
  }
}
