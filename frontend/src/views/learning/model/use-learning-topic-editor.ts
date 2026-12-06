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
import { useSaveLearningTopicDraftMutation } from '../api/mutations/use-save-learning-topic-draft-mutation'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import {
  isDefinitiveLearningFailure,
  isLearningOperationTerminal,
  isLearningTestCopySourceConflict,
  learningErrorMessage,
} from './learning-errors'
import { learningTopicDraftContentSchema } from './learning-topic-content.schema'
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
type Feedback = { error: string | null; conflicted: boolean }
const initialFeedback: Feedback = { error: null, conflicted: false }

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
  const saveLock = useRef(false)
  const publishLock = useRef(false)
  const copyOperationRef = useRef<CopyOperation | null>(null)

  const reportFailure = useCallback(
    (error: unknown) => {
      if (!isActive()) return
      const message = learningErrorMessage(error)
      toast.error(message)
      setFeedback((current) => ({
        error: message,
        conflicted:
          current.conflicted ||
          (error instanceof LearningApiError && error.code === 'CONFLICT'),
      }))
      const shouldClearPendingOperation =
        error instanceof LearningApiError &&
        error.code !== 'UNAUTHORIZED' &&
        (isDefinitiveLearningFailure(error) ||
          isLearningOperationTerminal(error))
      if (shouldClearPendingOperation) setPublicationOperation(null)
      if (shouldClearPendingOperation) {
        copyOperationRef.current = null
        setCopyOperation(null)
      }
    },
    [isActive]
  )
  const reportCopyFailure = useCallback(
    (error: unknown) => {
      if (!isActive()) return
      if (!isLearningTestCopySourceConflict(error)) {
        reportFailure(error)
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
    [isActive, queryClient, reportFailure]
  )

  const saveMutation = useSaveLearningTopicDraftMutation({
    onSuccess: (result, { content }) => {
      if (!isActive()) return
      draft.markSaved(result.revision, content)
      setFeedback(initialFeedback)
      toast.success('Topic draft saved.')
    },
    onError: reportFailure,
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
    onError: reportFailure,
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

  const operationPending =
    saveMutation.isPending ||
    publicationMutation.isPending ||
    copyMutation.isPending ||
    isReloadingLatest
  const hasPendingPublication = publicationOperation !== null
  const hasPendingCopy = copyOperation !== null
  const canSave =
    draft.dirty &&
    !operationPending &&
    !hasPendingPublication &&
    !hasPendingCopy &&
    !feedback.conflicted
  const canPublish =
    !operationPending &&
    !feedback.conflicted &&
    !hasPendingCopy &&
    (hasPendingPublication || !draft.dirty)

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
    saveMutation.mutate({
      topicId,
      revision: draft.revision,
      content: parsed.data,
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
    if (operationPending || hasPendingPublication || publishLock.current) return
    let operation = copyOperationRef.current
    if (operation) {
      if (
        source &&
        (source.testId !== operation.source.testId ||
          source.snapshot !== operation.source.snapshot ||
          source.revision !== operation.source.revision)
      )
        return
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
            setFeedback(initialFeedback)
          })
          .catch((error: unknown) => reportFailure(error))
          .finally(() => {
            if (isActive()) setIsReloadingLatest(false)
          })
      },
    })
  }

  useLearningNavigationWarning(
    draft.dirty || operationPending || hasPendingPublication || hasPendingCopy,
    hasPendingPublication
      ? 'Leaving now will discard the publication ticket needed to retry safely.'
      : hasPendingCopy
        ? 'A copy may still be processing. Leave only after the copy finishes or retry it here.'
        : 'Leave without saving? Unsaved topic changes in this tab will be lost.',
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
    canSave,
    canPublish,
    save,
    publish,
    copyExercise,
    reloadLatest,
  }
}
