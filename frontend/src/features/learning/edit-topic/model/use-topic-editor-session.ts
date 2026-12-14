'use client'

import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  LearningApiError,
  isLearningAccessDenied,
  learningErrorMessage,
} from '@/entities/learning'
import { type LearningTopicPublicationOperation } from '../api/use-publish-learning-topic-mutation'
import {
  type CopyOperation,
  type RemovalOperation,
  type RestorationOperation,
  endsPendingOperation,
  initialFeedback,
} from './learning-topic-editor-operations'
import { useOperationSlot } from './use-operation-slot'

// Holds what every operation reports into: the visible feedback and the
// operations that may still be processing on the server.
export function useTopicEditorSession({
  isActive,
}: {
  isActive: () => boolean
}) {
  const [feedback, setFeedback] = useState(initialFeedback)
  const [publicationOperation, setPublicationOperation] =
    useState<LearningTopicPublicationOperation | null>(null)
  const copySlot = useOperationSlot<CopyOperation>()
  const removalSlot = useOperationSlot<RemovalOperation>()
  const restorationSlot = useOperationSlot<RestorationOperation>()
  const publishLockRef = useRef(false)

  const reportFailure = useCallback(
    (error: unknown, topicAccessOperation = true) => {
      if (!isActive()) return
      const message = learningErrorMessage(error)
      toast.error(message)
      setFeedback((current) => ({
        ...current,
        error: message,
        conflicted:
          current.conflicted ||
          (error instanceof LearningApiError && error.code === 'CONFLICT'),
        accessDenied:
          current.accessDenied ||
          (topicAccessOperation && isLearningAccessDenied(error)),
      }))
      if (!endsPendingOperation(error)) return
      setPublicationOperation(null)
      copySlot.clear()
      removalSlot.clear()
      restorationSlot.clear()
    },
    [isActive, copySlot, removalSlot, restorationSlot]
  )

  return {
    feedback,
    setFeedback,
    publicationOperation,
    setPublicationOperation,
    copySlot,
    removalSlot,
    restorationSlot,
    publishLockRef,
    reportFailure,
  }
}
