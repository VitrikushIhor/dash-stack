'use client'

import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  LearningApiError,
  type RequestLearningConfirmation,
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_RESULT,
  type TopicExerciseRemovalChoice,
  canRemoveTopicExercise,
  isLearningAccessDenied,
  isPublishedTopicExercise,
  learningQueryKeys,
  topicExerciseRemovalCopy,
} from '@/entities/learning'
import { useRemoveLearningTopicExerciseMutation } from '../api/use-remove-learning-topic-exercise-mutation'
import {
  REMOVAL_SUCCESS_MESSAGE,
  type RemovalOperation,
  type TopicDraftView,
  initialFeedback,
} from './learning-topic-editor-operations'
import type { TopicOperationDeps } from './topic-operation-deps'

const EXERCISES_CHANGED_MESSAGE =
  'The exercise list changed elsewhere. Your topic edits are still here; load the latest draft to reconcile.'

export function useTopicRemoval({
  topicId,
  draft,
  session,
  isActive,
  loadLatest,
  requestConfirmation,
}: Pick<TopicOperationDeps, 'topicId' | 'draft' | 'session' | 'isActive'> & {
  loadLatest: () => Promise<TopicDraftView | undefined>
  requestConfirmation: RequestLearningConfirmation
}) {
  const queryClient = useQueryClient()
  const { removalSlot, reportFailure } = session

  // A detached exercise becomes a private standalone test or is deleted, which
  // changes the owner's library and the tests available to copy.
  const invalidateDetachedTestQueries = () => {
    void queryClient.invalidateQueries({
      queryKey: learningQueryKeys.ownedTestLibraryPrefix(),
    })
    void queryClient.invalidateQueries({
      queryKey: learningQueryKeys.copySourcesPrefix(),
    })
  }

  const reconcileAfterAccessDenied = (error: unknown) => {
    void loadLatest()
      .then((latest) => {
        if (!isActive()) return
        if (!latest) {
          reportFailure(
            new LearningApiError('Topic draft is unavailable.', 'NOT_FOUND')
          )
          return
        }
        removalSlot.clear()
        draft.refreshExercises(latest.exercises, latest.revision)
        if (error instanceof LearningApiError && error.code === 'NOT_FOUND') {
          toast.error(EXERCISES_CHANGED_MESSAGE)
          session.setFeedback((current) => ({
            ...current,
            error: EXERCISES_CHANGED_MESSAGE,
            conflicted: true,
          }))
          return
        }
        reportFailure(error, false)
      })
      .catch((accessError: unknown) => reportFailure(accessError))
  }

  const mutation = useRemoveLearningTopicExerciseMutation({
    onSuccess: (result) => {
      if (!isActive()) return
      if (!removalSlot.ref.current) return
      draft.markExerciseRemoved(result.testId, result.result, result.revision)
      removalSlot.clear()
      session.setFeedback(initialFeedback)
      toast.success(REMOVAL_SUCCESS_MESSAGE[result.result])
      if (result.result !== TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT)
        invalidateDetachedTestQueries()
    },
    onError: (error) => {
      if (isLearningAccessDenied(error)) reconcileAfterAccessDenied(error)
      else reportFailure(error)
    },
  })

  const retry = () => {
    if (removalSlot.ref.current) {
      mutation.mutate({ topicId, ...removalSlot.ref.current })
    }
  }

  const confirm = (testId: string, choice: TopicExerciseRemovalChoice) => {
    const exercise = draft.exercises.find((item) => item.testId === testId)
    if (!exercise || !canRemoveTopicExercise(exercise, choice)) return
    const wasPublished = isPublishedTopicExercise(exercise)
    requestConfirmation({
      action: 'remove-exercise',
      ...topicExerciseRemovalCopy(exercise, choice),
      onConfirm: () => {
        const operation: RemovalOperation = {
          testId,
          choice: wasPublished ? TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE : choice,
          operationId: crypto.randomUUID(),
          expectedRevision: draft.revision,
        }
        removalSlot.set(operation)
        mutation.mutate({ topicId, ...operation })
      },
    })
  }

  return { isPending: mutation.isPending, retry, confirm }
}
