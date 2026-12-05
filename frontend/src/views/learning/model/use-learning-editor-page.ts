'use client'

import { useCallback } from 'react'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningTestDraft } from '../api/queries/use-learning-test-draft'

export function useLearningEditorPage(testId: string) {
  const { authState, refetch: refetchSession } = useCurrentUserState()
  const actorId =
    authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? authState.user.id
      : null
  const query = useLearningTestDraft(actorId, testId)
  const { refetch } = query
  const loadLatest = useCallback(async () => {
    const latest = await refetch()
    if (latest.isError) throw latest.error
    return latest.data
  }, [refetch])

  return {
    authState,
    actorId,
    draft: query.data,
    isLoading: query.isPending,
    error: query.error,
    loadLatest,
    retry: () => {
      void refetch()
    },
    retrySession: () => {
      void refetchSession()
    },
  }
}
