'use client'

import { useCallback } from 'react'
import { isLearningAccessDenied } from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningTopicDraft } from '../api/queries/use-learning-topic-draft'

export function useLearningTopicEditorPage(topicId: string) {
  const { authState, refetch: refetchSession } = useCurrentUserState()
  const actorId =
    authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? authState.user.id
      : null
  const query = useLearningTopicDraft(actorId, topicId)
  const { refetch } = query
  const loadLatest = useCallback(async () => {
    const latest = await refetch()
    if (latest.isError) throw latest.error
    return latest.data
  }, [refetch])

  return {
    authState,
    actorId,
    draft: isLearningAccessDenied(query.error) ? undefined : query.data,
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
