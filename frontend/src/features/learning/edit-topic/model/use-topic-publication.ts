'use client'

import { toast } from 'sonner'
import { isLearningAccessDenied } from '@/entities/learning'
import { usePublishLearningTopicMutation } from '../api/use-publish-learning-topic-mutation'
import { initialFeedback } from './learning-topic-editor-operations'
import type { TopicOperationDeps } from './topic-operation-deps'
import { MISSING_LATEST } from './use-topic-latest-draft'

export function useTopicPublication({
  topicId,
  draft,
  session,
  latest,
  isActive,
}: TopicOperationDeps) {
  const { publishLockRef } = session
  const mutation = usePublishLearningTopicMutation({
    onTicket: (operation) => {
      if (isActive()) session.setPublicationOperation(operation)
    },
    onSuccess: () => {
      if (!isActive()) return
      session.setPublicationOperation(null)
      draft.markPublished()
      session.setFeedback(initialFeedback)
      toast.success('Topic version published.')
    },
    onError: (error) => {
      session.reportFailure(error, false)
      if (isLearningAccessDenied(error)) {
        void latest.reload(
          (loaded) => draft.applyLatest(loaded),
          MISSING_LATEST.FAIL
        )
      }
    },
    onSettled: () => {
      publishLockRef.current = false
    },
  })

  // A retry replays the ticket kept from the interrupted attempt.
  const run = () => {
    publishLockRef.current = true
    mutation.mutate(
      session.publicationOperation ?? { topicId, revision: draft.revision }
    )
  }

  return { isPending: mutation.isPending, run }
}
