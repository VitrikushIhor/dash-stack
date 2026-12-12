'use client'

import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { LearningApiError } from '../api/learning-api'
import { learningQueryKeys } from '../api/learning-query-keys'
import { useCopyLearningTestToTopicMutation } from '../api/mutations/use-copy-learning-test-to-topic-mutation'
import {
  type LearningTopicPublicationOperation,
  usePublishLearningTopicMutation,
} from '../api/mutations/use-publish-learning-topic-mutation'
import { useRemoveLearningTopicExerciseMutation } from '../api/mutations/use-remove-learning-topic-exercise-mutation'
import { useRestoreLearningTopicExerciseMutation } from '../api/mutations/use-restore-learning-topic-exercise-mutation'
import { useSaveLearningTopicDraftMutation } from '../api/mutations/use-save-learning-topic-draft-mutation'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import {
  isDefinitiveLearningFailure,
  isLearningAccessDenied,
  isLearningOperationTerminal,
  isLearningTestCopySourceConflict,
  learningErrorMessage,
} from './learning-errors'
import { learningTopicDraftContentSchema } from './learning-topic-content.schema'
import {
  TOPIC_EXERCISE_REMOVAL,
  TOPIC_EXERCISE_REMOVAL_RESULT,
  type TopicExerciseRemovalChoice,
  type TopicExerciseRemovalResult,
  canRemoveTopicExercise,
  canRestoreTopicExercise,
  isPublishedTopicExercise,
  topicExerciseRemovalCopy,
} from './learning-topic-exercise'
import type { RequestLearningConfirmation } from './use-learning-confirmation'
import { useLearningNavigationWarning } from './use-learning-navigation-warning'
import { useLearningPageLifetime } from './use-learning-page-lifetime'
import { useLearningTopicDraftState } from './use-learning-topic-draft-state'

type TopicDraftView = Awaited<ReturnType<typeof topicAuthoringApi.getDraft>>
type CopySource = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>['items'][number]
type CopyOperation = {
  source: CopySource
  operationId: string
  expectedTopicRevision: number
}
type RemovalOperation = {
  testId: string
  choice: TopicExerciseRemovalChoice
  operationId: string
  expectedRevision: number
}
type RestorationOperation = {
  testId: string
  operationId: string
  expectedRevision: number
}
type Feedback = {
  error: string | null
  conflicted: boolean
  accessDenied: boolean
}
const initialFeedback: Feedback = {
  error: null,
  conflicted: false,
  accessDenied: false,
}

const REMOVAL_SUCCESS_MESSAGE = {
  REMOVED_FROM_DRAFT:
    'Exercise removed from the draft. It stays published until you publish the topic.',
  KEPT_PRIVATE: 'Exercise removed from the topic and kept as a private test.',
  DELETED: 'Exercise removed from the topic and deleted.',
} as const satisfies Record<TopicExerciseRemovalResult, string>

const NAVIGATION_WARNING = {
  PUBLICATION:
    'Leaving now will discard the publication ticket needed to retry safely.',
  COPY: 'A copy may still be processing. Leave only after the copy finishes or retry it here.',
  RESTORATION:
    'A restore may still be processing. Leave only after the restore finishes or retry it here.',
  UNSAVED:
    'Leave without saving? Unsaved topic changes in this tab will be lost.',
} as const

function endsPendingOperation(error: unknown): boolean {
  if (!(error instanceof LearningApiError) || error.code === 'UNAUTHORIZED')
    return false
  return (
    isDefinitiveLearningFailure(error) || isLearningOperationTerminal(error)
  )
}

function isSameCopySource(left: CopySource, right: CopySource): boolean {
  return (
    left.testId === right.testId &&
    left.snapshot === right.snapshot &&
    left.revision === right.revision
  )
}

function navigationWarning(
  hasPendingPublication: boolean,
  hasPendingCopy: boolean,
  hasPendingRestoration: boolean
): string {
  if (hasPendingPublication) return NAVIGATION_WARNING.PUBLICATION
  if (hasPendingCopy) return NAVIGATION_WARNING.COPY
  if (hasPendingRestoration) return NAVIGATION_WARNING.RESTORATION
  return NAVIGATION_WARNING.UNSAVED
}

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
  const [copyOperation, setCopyOperation] = useState<CopyOperation | null>(null)
  const [removalOperation, setRemovalOperation] =
    useState<RemovalOperation | null>(null)
  const [restorationOperation, setRestorationOperation] =
    useState<RestorationOperation | null>(null)
  const saveLock = useRef(false)
  const publishLock = useRef(false)
  const copyOperationRef = useRef<CopyOperation | null>(null)
  const removalOperationRef = useRef<RemovalOperation | null>(null)
  const restorationOperationRef = useRef<RestorationOperation | null>(null)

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
        copyOperationRef.current = null
        setCopyOperation(null)
        removalOperationRef.current = null
        setRemovalOperation(null)
        restorationOperationRef.current = null
        setRestorationOperation(null)
      }
    },
    [isActive]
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
      copyOperationRef.current = null
      setCopyOperation(null)
      void queryClient.invalidateQueries({
        queryKey: learningQueryKeys.copySourcesPrefix(),
      })
    },
    [isActive, loadLatest, queryClient, reportFailure]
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
      const operation = copyOperationRef.current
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
      copyOperationRef.current = null
      setCopyOperation(null)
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
      const operation = removalOperationRef.current
      if (!operation) return
      draft.markExerciseRemoved(result.testId, result.result, result.revision)
      removalOperationRef.current = null
      setRemovalOperation(null)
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
          removalOperationRef.current = null
          setRemovalOperation(null)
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
      if (!isActive() || !restorationOperationRef.current) return
      draft.markExerciseRestored(result.testId, result.revision)
      restorationOperationRef.current = null
      setRestorationOperation(null)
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
  const hasPendingCopy = copyOperation !== null
  const hasPendingRemoval = removalOperation !== null
  const hasPendingRestoration = restorationOperation !== null
  const editingBlocked = [
    operationPending,
    feedback.accessDenied,
    feedback.conflicted,
    hasPendingCopy,
    hasPendingRemoval,
    hasPendingRestoration,
  ].some(Boolean)
  const canSave = draft.dirty && !editingBlocked && !hasPendingPublication
  const canPublish = !editingBlocked && (hasPendingPublication || !draft.dirty)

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
    const copyBlocked = [
      operationPending,
      hasPendingPublication,
      hasPendingRemoval,
    ].some(Boolean)
    if (copyBlocked || publishLock.current) return
    let operation = copyOperationRef.current
    if (operation) {
      if (source && !isSameCopySource(source, operation.source)) return
    } else {
      if (!source || feedback.conflicted) return
      operation = {
        source,
        operationId: crypto.randomUUID(),
        expectedTopicRevision: draft.revision,
      }
      copyOperationRef.current = operation
      setCopyOperation(operation)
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

  const removalBlocked = [
    operationPending,
    hasPendingPublication,
    hasPendingCopy,
    feedback.conflicted,
  ].some(Boolean)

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
        removalOperationRef.current = operation
        setRemovalOperation(operation)
        removalMutation.mutate({ topicId, ...operation })
      },
    })
  }

  const removeExercise = (
    testId?: string,
    choice: TopicExerciseRemovalChoice = TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE
  ) => {
    if (removalOperationRef.current) {
      removalMutation.mutate({
        topicId,
        ...removalOperationRef.current,
      })
      return
    }
    if (!testId || removalBlocked || publishLock.current) return
    confirmExerciseRemoval(testId, choice)
  }

  const restorationBlocked = [
    operationPending,
    draft.dirty,
    hasPendingPublication,
    hasPendingCopy,
    hasPendingRemoval,
    feedback.conflicted,
  ].some(Boolean)

  const restoreExercise = (testId: string) => {
    if (restorationOperationRef.current) {
      restorationMutation.mutate({
        topicId,
        ...restorationOperationRef.current,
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
    restorationOperationRef.current = operation
    setRestorationOperation(operation)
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
            restorationOperationRef.current = null
            setRestorationOperation(null)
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
      copyOperationRef.current = null
      setCopyOperation(null)
      restorationOperationRef.current = null
      setRestorationOperation(null)
      setFeedback(initialFeedback)
    } catch (error: unknown) {
      reportFailure(error)
    } finally {
      if (isActive()) setIsReloadingLatest(false)
    }
  }

  const hasUnfinishedWork = [
    draft.dirty,
    operationPending,
    hasPendingPublication,
    hasPendingCopy,
    hasPendingRemoval,
    hasPendingRestoration,
  ].some(Boolean)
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
    pendingCopy: copyOperation,
    isCopying: copyMutation.isPending,
    pendingRemoval: removalOperation,
    isRemovingExercise: removalMutation.isPending,
    pendingRestoration: restorationOperation,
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
