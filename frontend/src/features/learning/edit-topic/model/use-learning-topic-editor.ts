'use client'

import {
  type RequestLearningConfirmation,
  TOPIC_EXERCISE_REMOVAL,
  type TopicExerciseRemovalChoice,
  useLearningNavigationWarning,
  useLearningPageLifetime,
} from '@/entities/learning'
import {
  type CopySource,
  type TopicDraftView,
  initialFeedback,
  navigationWarning,
  topicEditorGuards,
} from './learning-topic-editor-operations'
import { useLearningTopicDraftState } from './use-learning-topic-draft-state'
import { useTopicCopy } from './use-topic-copy'
import { useTopicEditorSession } from './use-topic-editor-session'
import { MISSING_LATEST, useTopicLatestDraft } from './use-topic-latest-draft'
import { useTopicPublication } from './use-topic-publication'
import { useTopicRemoval } from './use-topic-removal'
import { useTopicRestoration } from './use-topic-restoration'
import { useTopicSave } from './use-topic-save'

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
  const { isActive } = useLearningPageLifetime()
  const session = useTopicEditorSession({ isActive })
  const {
    feedback,
    setFeedback,
    publicationOperation,
    setPublicationOperation,
    copySlot,
    removalSlot,
    restorationSlot,
    publishLockRef,
    reportFailure,
  } = session
  const latest = useTopicLatestDraft({ isActive, loadLatest, reportFailure })
  const deps = { topicId, draft, session, latest, isActive }

  const save = useTopicSave(deps)
  const publication = useTopicPublication(deps)
  const copy = useTopicCopy({ ...deps, loadLatest })
  const removal = useTopicRemoval({ ...deps, loadLatest, requestConfirmation })
  const restoration = useTopicRestoration(deps)

  const operationPending = [
    save.isPending,
    publication.isPending,
    copy.isPending,
    removal.isPending,
    restoration.isPending,
    latest.isReloadingLatest,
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

  const publish = () => {
    if (operationPending || feedback.conflicted || publishLockRef.current)
      return
    if (publicationOperation) {
      publication.run()
      return
    }
    if (!canPublish) return
    requestConfirmation({
      action: 'publish-topic',
      title: 'Publish topic',
      description: 'Publish the saved topic materials and exercise order?',
      onConfirm: publication.run,
    })
  }

  const copyExercise = (source?: CopySource) => {
    if (copyBlocked || publishLockRef.current) return
    copy.run(source)
  }

  const removeExercise = (
    testId?: string,
    choice: TopicExerciseRemovalChoice = TOPIC_EXERCISE_REMOVAL.KEEP_PRIVATE
  ) => {
    if (removalSlot.ref.current) {
      removal.retry()
      return
    }
    if (!testId || removalBlocked || publishLockRef.current) return
    removal.confirm(testId, choice)
  }

  const restoreExercise = (testId: string) => {
    if (restorationSlot.ref.current) {
      restoration.retry()
      return
    }
    if (restorationBlocked || publishLockRef.current) return
    restoration.start(testId)
  }

  const reloadLatest = () => {
    if (!feedback.conflicted || operationPending) return
    requestConfirmation({
      action: 'reload-draft',
      title: 'Load latest topic draft',
      description:
        'Load the latest saved topic draft and discard the edits in this tab?',
      onConfirm: () => {
        void latest.reload((loaded) => {
          draft.applyLatest(loaded)
          setPublicationOperation(null)
          restorationSlot.clear()
          setFeedback(initialFeedback)
        }, MISSING_LATEST.IGNORE)
      },
    })
  }

  const checkAccessAndReload = async () => {
    if (!feedback.accessDenied || operationPending || !isActive()) return
    await latest.reload((loaded) => {
      draft.applyLatest(loaded)
      setPublicationOperation(null)
      copySlot.clear()
      restorationSlot.clear()
      setFeedback(initialFeedback)
    }, MISSING_LATEST.FAIL)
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
    isSaving: save.isPending,
    isPublishing: publication.isPending,
    isReloadingLatest: latest.isReloadingLatest,
    hasPendingPublication,
    pendingCopy: copySlot.operation,
    isCopying: copy.isPending,
    pendingRemoval: removalSlot.operation,
    isRemovingExercise: removal.isPending,
    pendingRestoration: restorationSlot.operation,
    isRestoringExercise: restoration.isPending,
    canSave,
    canPublish,
    save: () => {
      if (canSave) save.run()
    },
    publish,
    copyExercise,
    removeExercise,
    restoreExercise,
    reloadLatest,
    checkAccessAndReload,
    accessDenied: feedback.accessDenied,
  }
}
