'use client'

import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  LearningApiError,
  type RequestLearningConfirmation,
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_RESULT,
  type TopicExerciseRemovalChoice,
  canRemoveTopicExercise,
  canRestoreTopicExercise,
  isLearningAccessDenied,
  isLearningTestCopySourceConflict,
  isPublishedTopicExercise,
  learningErrorMessage,
  learningQueryKeys,
  learningTopicDraftContentSchema,
  topicExerciseRemovalCopy,
  useLearningNavigationWarning,
  useLearningPageLifetime,
} from '@/entities/learning'
import { useCopyLearningTestToTopicMutation } from '../api/use-copy-learning-test-to-topic-mutation'
import {
  type LearningTopicPublicationOperation,
  usePublishLearningTopicMutation,
} from '../api/use-publish-learning-topic-mutation'
import { useRemoveLearningTopicExerciseMutation } from '../api/use-remove-learning-topic-exercise-mutation'
import { useRestoreLearningTopicExerciseMutation } from '../api/use-restore-learning-topic-exercise-mutation'
import { useSaveLearningTopicDraftMutation } from '../api/use-save-learning-topic-draft-mutation'
import {
  type CopyOperation,
  type CopySource,
  REMOVAL_SUCCESS_MESSAGE,
  type RemovalOperation,
  type RestorationOperation,
  type TopicDraftView,
  endsPendingOperation,
  initialFeedback,
  isSameCopySource,
  navigationWarning,
  topicEditorGuards,
} from './learning-topic-editor-operations'
import { useLearningTopicDraftState } from './use-learning-topic-draft-state'
import { useOperationSlot } from './use-operation-slot'

export function useLearningTopicEditor({
  topicId,
  initialDraft,
  loadLatest,
  requestConfirmation,
}: {
  topicId: string
  initialDraft: TopicDraftView
  loadLatest: () => Promise<TopicDraftView | undefined>
  requestConfirmation: RequestLearningConfirmation
}) {
  const draft = useLearningTopicDraftState(initialDraft)
  const queryClient = useQueryClient()
  const { isActive } = useLearningPageLifetime()
  const [feedback, setFeedback] = useState(initialFeedback)
  const [isReloadingLatest, setIsReloadingLatest] = useState(false)
  const [publicationOperation, setPublicationOperation] =
    useState<LearningTopicPublicationOperation | null>(null)
  const copySlot = useOperationSlot<CopyOperation>()
  const removalSlot = useOperationSlot<RemovalOperation>()
  const restorationSlot = useOperationSlot<RestorationOperation>()
  const saveLock = useRef(false)
  const publishLock = useRef(false)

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
      const shouldClearPendingOperation = endsPendingOperation(error)
      if (shouldClearPendingOperation) setPublicationOperation(null)
      if (shouldClearPendingOperation) {
        copySlot.clear()
        removalSlot.clear()
        restorationSlot.clear()
      }
    },
    [isActive, copySlot, removalSlot, restorationSlot]
  )
  const reportCopyFailure = useCallback(
    (error: unknown) => {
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
      setFeedback((current) => ({ ...current, error: message }))
      copySlot.clear()
      void queryClient.invalidateQueries({
        queryKey: learningQueryKeys.copySourcesPrefix(),
      })
    },
    [isActive, loadLatest, queryClient, reportFailure, copySlot]
  )

  const saveMutation = useSaveLearningTopicDraftMutation({
    onSuccess: (result, { content, exerciseOrder }) => {
      if (!isActive()) return
      draft.markSaved(result.revision, content, exerciseOrder)
      setFeedback(initialFeedback)
      toast.success('Topic draft saved.')
    },
    onError: (error) => reportFailure(error),
    onSettled: () => {
      saveLock.current = false
    },
  })
  const publicationMutation = usePublishLearningTopicMutation({
    onTicket: (operation) => {
      if (isActive()) setPublicationOperation(operation)
    },
    onSuccess: () => {
      if (!isActive()) return
      setPublicationOperation(null)
      draft.markPublished()
      setFeedback(initialFeedback)
      toast.success('Topic version published.')
    },
    onError: (error) => {
      reportFailure(error, false)
      if (isLearningAccessDenied(error)) {
        setIsReloadingLatest(true)
        void loadLatest()
          .then((latest) => {
            if (!isActive()) return
            if (!latest) {
              reportFailure(
                new LearningApiError('Topic draft is unavailable.', 'NOT_FOUND')
              )
              return
            }
            draft.applyLatest(latest)
          })
          .catch((accessError: unknown) => reportFailure(accessError))
          .finally(() => {
            if (isActive()) setIsReloadingLatest(false)
          })
      }
    },
    onSettled: () => {
      publishLock.current = false
    },
  })
  const copyMutation = useCopyLearningTestToTopicMutation({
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
      setFeedback(initialFeedback)
      toast.success('Exercise copied to this topic.')
    },
    onError: reportCopyFailure,
  })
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
  const removalMutation = useRemoveLearningTopicExerciseMutation({
    onSuccess: (result) => {
      if (!isActive()) return
      const operation = removalSlot.ref.current
      if (!operation) return
      draft.markExerciseRemoved(result.testId, result.result, result.revision)
      removalSlot.clear()
      setFeedback(initialFeedback)
      toast.success(REMOVAL_SUCCESS_MESSAGE[result.result])
      if (result.result !== TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT)
        invalidateDetachedTestQueries()
    },
    onError: (error) => {
      if (!isLearningAccessDenied(error)) {
        reportFailure(error)
        return
      }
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
            const message =
              'The exercise list changed elsewhere. Your topic edits are still here; load the latest draft to reconcile.'
            toast.error(message)
            setFeedback((current) => ({
              ...current,
              error: message,
              conflicted: true,
            }))
            return
          }
          reportFailure(error, false)
        })
        .catch((accessError: unknown) => reportFailure(accessError))
    },
  })
  const restorationMutation = useRestoreLearningTopicExerciseMutation({
    onSuccess: (result) => {
      if (!isActive() || !restorationSlot.ref.current) return
      draft.markExerciseRestored(result.testId, result.revision)
      restorationSlot.clear()
      setFeedback(initialFeedback)
      toast.success('Exercise restored to the topic draft.')
    },
    onError: (error) => reportFailure(error),
  })

  const operationPending = [
    saveMutation.isPending,
    publicationMutation.isPending,
    copyMutation.isPending,
    removalMutation.isPending,
    restorationMutation.isPending,
    isReloadingLatest,
  ].some(Boolean)
  const hasPendingPublication = publicationOperation !== null
  const hasPendingCopy = copySlot.operation !== null
  const hasPendingRemoval = removalSlot.operation !== null
  const hasPendingRestoration = restorationSlot.operation !== null
  const {
    canSave,
    canPublish,
    copyBlocked,
    removalBlocked,
    restorationBlocked,
    hasUnfinishedWork,
  } = topicEditorGuards({
    dirty: draft.dirty,
    operationPending,
    accessDenied: feedback.accessDenied,
    conflicted: feedback.conflicted,
    hasPendingPublication,
    hasPendingCopy,
    hasPendingRemoval,
    hasPendingRestoration,
  })

  const save = () => {
    if (!canSave || saveLock.current) return
    const snapshot = structuredClone(draft.content)
    const parsed = learningTopicDraftContentSchema.safeParse(snapshot)
    if (!parsed.success) {
      const message =
        'The topic draft contains invalid content. Review the fields and try again.'
      toast.error(message)
      setFeedback((current) => ({ ...current, error: message }))
      return
    }
    saveLock.current = true
    setFeedback((current) => ({ ...current, error: null }))
    const exerciseOrder = [...draft.exerciseOrder]
    saveMutation.mutate({
      topicId,
      revision: draft.revision,
      content: parsed.data,
      exerciseOrder,
    })
  }

  const publish = () => {
    if (operationPending || feedback.conflicted || publishLock.current) return
    const apply = () => {
      publishLock.current = true
      publicationMutation.mutate(
        publicationOperation ?? { topicId, revision: draft.revision }
      )
    }
    if (publicationOperation) {
      apply()
      return
    }
    if (!canPublish) return
    requestConfirmation({
      action: 'publish-topic',
      title: 'Publish topic',
      description: 'Publish the saved topic materials and exercise order?',
      onConfirm: apply,
    })
  }

  const copyExercise = (source?: CopySource) => {
    if (copyBlocked || publishLock.current) return
    let operation = copySlot.ref.current
    if (operation) {
      if (source && !isSameCopySource(source, operation.source)) return
    } else {
      if (!source || feedback.conflicted) return
      operation = {
        source,
        operationId: crypto.randomUUID(),
        expectedTopicRevision: draft.revision,
      }
      copySlot.set(operation)
    }
    copyMutation.mutate({
      topicId,
      sourceTestId: operation.source.testId,
      sourceSnapshot: operation.source.snapshot,
      expectedSourceRevision: operation.source.revision,
      expectedTopicRevision: operation.expectedTopicRevision,
      operationId: operation.operationId,
    })
  }

  const confirmExerciseRemoval = (
    testId: string,
    choice: TopicExerciseRemovalChoice
  ) => {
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
        removalMutation.mutate({ topicId, ...operation })
      },
    })
  }

  const removeExercise = (
    testId?: string,
    choice: TopicExerciseRemovalChoice = TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE
  ) => {
    if (removalSlot.ref.current) {
      removalMutation.mutate({
        topicId,
        ...removalSlot.ref.current,
      })
      return
    }
    if (!testId || removalBlocked || publishLock.current) return
    confirmExerciseRemoval(testId, choice)
  }

  const restoreExercise = (testId: string) => {
    if (restorationSlot.ref.current) {
      restorationMutation.mutate({
        topicId,
        ...restorationSlot.ref.current,
      })
      return
    }
    const exercise = draft.exercises.find((item) => item.testId === testId)
    if (!exercise || !canRestoreTopicExercise(exercise)) return
    if (restorationBlocked || publishLock.current) return
    const operation: RestorationOperation = {
      testId,
      operationId: crypto.randomUUID(),
      expectedRevision: draft.revision,
    }
    restorationSlot.set(operation)
    restorationMutation.mutate({ topicId, ...operation })
  }

  const reloadLatest = () => {
    if (!feedback.conflicted || operationPending) return
    requestConfirmation({
      action: 'reload-draft',
      title: 'Load latest topic draft',
      description:
        'Load the latest saved topic draft and discard the edits in this tab?',
      onConfirm: () => {
        setIsReloadingLatest(true)
        void loadLatest()
          .then((latest) => {
            if (!isActive() || !latest) return
            draft.applyLatest(latest)
            setPublicationOperation(null)
            restorationSlot.clear()
            setFeedback(initialFeedback)
          })
          .catch((error: unknown) => reportFailure(error))
          .finally(() => {
            if (isActive()) setIsReloadingLatest(false)
          })
      },
    })
  }

  const checkAccessAndReload = async () => {
    if (!feedback.accessDenied || operationPending || !isActive()) return
    setIsReloadingLatest(true)
    try {
      const latest = await loadLatest()
      if (!isActive()) return
      if (!latest) {
        throw new LearningApiError('Topic draft is unavailable.', 'NOT_FOUND')
      }
      draft.applyLatest(latest)
      setPublicationOperation(null)
      copySlot.clear()
      restorationSlot.clear()
      setFeedback(initialFeedback)
    } catch (error: unknown) {
      reportFailure(error)
    } finally {
      if (isActive()) setIsReloadingLatest(false)
    }
  }

  useLearningNavigationWarning(
    !feedback.accessDenied && hasUnfinishedWork,
    navigationWarning(
      hasPendingPublication,
      hasPendingCopy,
      hasPendingRestoration
    ),
    requestConfirmation
  )

  return {
    ...draft,
    error: feedback.error,
    conflicted: feedback.conflicted,
    isSaving: saveMutation.isPending,
    isPublishing: publicationMutation.isPending,
    isReloadingLatest,
    hasPendingPublication,
    pendingCopy: copySlot.operation,
    isCopying: copyMutation.isPending,
    pendingRemoval: removalSlot.operation,
    isRemovingExercise: removalMutation.isPending,
    pendingRestoration: restorationSlot.operation,
    isRestoringExercise: restorationMutation.isPending,
    canSave,
    canPublish,
    save,
    publish,
    copyExercise,
    removeExercise,
    restoreExercise,
    reloadLatest,
    checkAccessAndReload,
    accessDenied: feedback.accessDenied,
  }
}
