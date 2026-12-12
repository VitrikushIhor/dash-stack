'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { LearningApiError } from '../api/learning-api'
import {
  type LearningTopicVisibilityOperation,
  useChangeLearningTopicVisibilityMutation,
} from '../api/mutations/use-change-learning-topic-visibility-mutation'
import {
  isDefinitiveLearningFailure,
  learningErrorMessage,
} from './learning-errors'
import type { LearningTestVisibility } from './learning-test-visibility'
import type { RequestLearningConfirmation } from './use-learning-confirmation'
import { useLearningPageLifetime } from './use-learning-page-lifetime'

// A conflict means another tab changed the topic's access; reload its revision
// so the owner can retry against the current state.
export function useLearningTopicVisibility({
  topicId,
  initialAccessRevision,
  loadAccessRevision,
  requestConfirmation,
  blocked,
}: {
  topicId: string
  initialAccessRevision: number
  loadAccessRevision: () => Promise<number | undefined>
  requestConfirmation: RequestLearningConfirmation
  blocked: boolean
}) {
  const { isActive } = useLearningPageLifetime()
  const [accessRevision, setAccessRevision] = useState(initialAccessRevision)
  const [visibility, setVisibility] = useState<LearningTestVisibility | ''>('')
  const [pendingOperation, setPendingOperation] =
    useState<LearningTopicVisibilityOperation | null>(null)
  const changeLock = useRef(false)

  const refreshAccessRevision = () => {
    void loadAccessRevision()
      .then((latest) => {
        if (isActive() && latest !== undefined) setAccessRevision(latest)
      })
      .catch((error: unknown) => {
        if (isActive()) toast.error(learningErrorMessage(error))
      })
  }

  const mutation = useChangeLearningTopicVisibilityMutation({
    onTicket: (operation) => {
      if (isActive()) setPendingOperation(operation)
    },
    onSuccess: (result) => {
      if (!isActive()) return
      setPendingOperation(null)
      setVisibility('')
      setAccessRevision(result.accessRevision)
      toast.success(`Visibility changed to ${result.visibility.toLowerCase()}.`)
    },
    onError: (error) => {
      if (!isActive()) return
      if (isDefinitiveLearningFailure(error)) setPendingOperation(null)
      toast.error(learningErrorMessage(error))
      if (error instanceof LearningApiError && error.code === 'CONFLICT')
        refreshAccessRevision()
    },
    onSettled: () => {
      changeLock.current = false
    },
  })

  const hasPendingVisibility = pendingOperation !== null
  const canChangeVisibility =
    !blocked &&
    !mutation.isPending &&
    (hasPendingVisibility || visibility !== '')

  const changeVisibility = () => {
    if (!canChangeVisibility || changeLock.current) return
    if (pendingOperation) {
      changeLock.current = true
      mutation.mutate(pendingOperation)
      return
    }
    if (visibility === '') return
    const target = visibility
    requestConfirmation({
      action: 'visibility',
      title: 'Change topic visibility',
      description: `Change topic visibility to ${target.toLowerCase()}?`,
      onConfirm: () => {
        changeLock.current = true
        mutation.mutate({ topicId, accessRevision, visibility: target })
      },
    })
  }

  return {
    visibility,
    setVisibility,
    isChangingVisibility: mutation.isPending,
    hasPendingVisibility,
    canChangeVisibility,
    changeVisibility,
  }
}
