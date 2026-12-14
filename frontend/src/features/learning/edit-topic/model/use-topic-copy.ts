'use client'

import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  isLearningAccessDenied,
  isLearningTestCopySourceConflict,
  learningErrorMessage,
  learningQueryKeys,
} from '@/entities/learning'
import { useCopyLearningTestToTopicMutation } from '../api/use-copy-learning-test-to-topic-mutation'
import {
  type CopySource,
  initialFeedback,
  isSameCopySource,
} from './learning-topic-editor-operations'
import type { TopicOperationDeps } from './topic-operation-deps'

export function useTopicCopy({
  topicId,
  draft,
  session,
  isActive,
  loadLatest,
}: Pick<TopicOperationDeps, 'topicId' | 'draft' | 'session' | 'isActive'> & {
  loadLatest: () => Promise<unknown>
}) {
  const queryClient = useQueryClient()
  const { copySlot, reportFailure } = session

  const reportCopyFailure = (error: unknown) => {
    if (!isActive()) return
    if (!isLearningTestCopySourceConflict(error)) {
      reportFailure(error, false)
      if (isLearningAccessDenied(error)) {
        void loadLatest().catch((accessError: unknown) => {
          reportFailure(accessError)
        })
      }
      return
    }
    const message = learningErrorMessage(error)
    toast.error(message)
    session.setFeedback((current) => ({ ...current, error: message }))
    copySlot.clear()
    void queryClient.invalidateQueries({
      queryKey: learningQueryKeys.copySourcesPrefix(),
    })
  }

  const mutation = useCopyLearningTestToTopicMutation({
    onSuccess: (result) => {
      if (!isActive()) return
      const operation = copySlot.ref.current
      if (!operation) return
      draft.addCopiedExercise(
        {
          testId: result.testId,
          title: operation.source.title,
          publishedPosition: null,
          status: 'AVAILABLE',
        },
        result.revision
      )
      copySlot.clear()
      session.setFeedback(initialFeedback)
      toast.success('Exercise copied to this topic.')
    },
    onError: reportCopyFailure,
  })

  // Without a source this retries the interrupted copy; a different source
  // than the interrupted one is ignored.
  const run = (source?: CopySource) => {
    let operation = copySlot.ref.current
    if (operation) {
      if (source && !isSameCopySource(source, operation.source)) return
    } else {
      if (!source || session.feedback.conflicted) return
      operation = {
        source,
        operationId: crypto.randomUUID(),
        expectedTopicRevision: draft.revision,
      }
      copySlot.set(operation)
    }
    mutation.mutate({
      topicId,
      sourceTestId: operation.source.testId,
      sourceSnapshot: operation.source.snapshot,
      expectedSourceRevision: operation.source.revision,
      expectedTopicRevision: operation.expectedTopicRevision,
      operationId: operation.operationId,
    })
  }

  return { isPending: mutation.isPending, run }
}
