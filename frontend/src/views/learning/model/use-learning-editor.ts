'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { LearningApiError } from '../api/learning-api'
import { learningDraftSchema } from './learning-content.schema'
import { isLearningAccessDenied, learningErrorMessage } from './learning-errors'
import type { RequestLearningConfirmation } from './use-learning-confirmation'
import {
  type LearningDraftView,
  useLearningDraftState,
} from './use-learning-draft-state'
import { useLearningNavigationWarning } from './use-learning-navigation-warning'
import { useLearningPageLifetime } from './use-learning-page-lifetime'
import { useLearningPublication } from './use-learning-publication'
import { useSaveLearningDraft } from './use-save-learning-draft'
import { validatePublishableContent } from './validate-learning-publication'

type EditorFeedback = {
  error: string | null
  conflicted: boolean
  accessDenied: boolean
}
const initialFeedback: EditorFeedback = {
  error: null,
  conflicted: false,
  accessDenied: false,
}

export function useLearningEditor({
  testId,
  initialDraft,
  loadLatest,
  requestConfirmation,
}: {
  testId: string
  initialDraft: LearningDraftView
  loadLatest: () => Promise<LearningDraftView | undefined>
  requestConfirmation: RequestLearningConfirmation
}) {
  const draft = useLearningDraftState(initialDraft)
  const { isActive } = useLearningPageLifetime()
  const reloadInFlight = useRef(false)
  const [isReloadingLatest, setIsReloadingLatest] = useState(false)
  const [feedback, setFeedback] = useState(initialFeedback)
  const [hasAttemptedPublish, setHasAttemptedPublish] = useState(false)
  const publishIssues = useMemo(
    () =>
      hasAttemptedPublish ? validatePublishableContent(draft.content) : [],
    [draft.content, hasAttemptedPublish]
  )
  const reportFailure = useCallback(
    (error: unknown) => {
      if (!isActive()) return
      toast.error(learningErrorMessage(error))
      setFeedback((current) => ({
        ...current,
        error: learningErrorMessage(error),
        conflicted:
          current.conflicted ||
          (error instanceof LearningApiError && error.code === 'CONFLICT'),
        accessDenied: current.accessDenied || isLearningAccessDenied(error),
      }))
    },
    [isActive]
  )

  const saving = useSaveLearningDraft({
    testId,
    onSaved: (revision, snapshot) => {
      if (!isActive()) return
      draft.markSaved(revision, snapshot)
      setFeedback(initialFeedback)
      toast.success('Draft saved.')
    },
    onFailure: reportFailure,
    isActive,
  })

  const publication = useLearningPublication({
    testId,
    onPublished: () => {
      setFeedback((current) => ({ ...current, error: null }))
      toast.success('Saved version published.')
    },
    onFailure: reportFailure,
    isActive,
    onVisibilityChanged: async (revision, visibility) => {
      if (!isActive()) return
      draft.setAccessRevision(revision)
      toast.success(`Visibility changed to ${visibility.toLowerCase()}.`)
      setFeedback((current) => ({ ...current, error: null }))
      try {
        const latest = await loadLatest()
        if (isActive() && latest) draft.setAccessRevision(latest.accessRevision)
      } catch (error: unknown) {
        if (!isActive()) return
        toast.error(learningErrorMessage(error))
        setFeedback((current) => ({
          ...current,
          error: `Visibility changed, but the current revision could not be loaded. ${learningErrorMessage(error)}`,
        }))
      }
    },
  })

  const operationPending =
    saving.isSaving ||
    publication.isPublishing ||
    publication.isChangingVisibility ||
    isReloadingLatest
  const unresolvedOperation =
    publication.hasPendingPublication || publication.hasPendingVisibility
  const canSave =
    draft.dirty &&
    !operationPending &&
    !unresolvedOperation &&
    !feedback.conflicted
  const canPublish =
    (!draft.dirty || publication.hasPendingPublication) &&
    !operationPending &&
    !publication.hasPendingVisibility &&
    !feedback.conflicted
  const canChangeVisibility =
    Boolean(publication.visibility) &&
    !operationPending &&
    !publication.hasPendingPublication &&
    !feedback.conflicted

  const navigationBlocked =
    draft.dirty || operationPending || unresolvedOperation
  const navigationMessage = unresolvedOperation
    ? 'Leaving now will discard the operation ticket needed to retry safely.'
    : operationPending
      ? 'An operation is still in progress. Leaving now may discard the ticket needed to retry safely.'
      : 'Leave without saving? Unsaved changes in this tab will be lost.'
  useLearningNavigationWarning(
    navigationBlocked,
    navigationMessage,
    requestConfirmation
  )

  const save = () => {
    if (!canSave) return
    const snapshot = structuredClone(draft.content)
    const parsed = learningDraftSchema.safeParse(snapshot)
    if (!parsed.success) {
      toast.error(
        'The draft contains invalid content. Review the fields and try again.'
      )
      setFeedback((current) => ({
        ...current,
        error:
          'The draft contains invalid content. Review the fields and try again.',
      }))
      return
    }
    setFeedback((current) => ({ ...current, error: null }))
    saving.save(snapshot, draft.revision)
  }
  const publish = () => {
    if (!canPublish) return
    if (publication.hasPendingPublication) {
      publication.publish(draft.revision)
      return
    }
    setHasAttemptedPublish(true)
    const issues = validatePublishableContent(draft.content)
    if (issues.length > 0) return
    requestConfirmation({
      action: 'publish',
      title: 'Publish test',
      description: 'Publish the saved version of this test?',
      onConfirm: () => publication.publish(draft.revision),
    })
  }
  const changeVisibility = () => {
    const target = publication.visibility
    if (!target || !canChangeVisibility) return
    const apply = () =>
      publication.changeVisibility({ revision: draft.accessRevision, target })
    if (publication.hasPendingVisibility) {
      apply()
      return
    }
    requestConfirmation({
      action: 'visibility',
      title: 'Change visibility',
      description: `Change visibility to ${target.toLowerCase()}?`,
      onConfirm: apply,
    })
  }
  const reloadConfirmed = async () => {
    if (reloadInFlight.current || !isActive()) return
    reloadInFlight.current = true
    setIsReloadingLatest(true)
    try {
      const latest = await loadLatest()
      if (!isActive() || !latest) return
      draft.applyLatest(latest)
      publication.reset()
      setHasAttemptedPublish(false)
      setFeedback(initialFeedback)
    } catch (error: unknown) {
      reportFailure(error)
    } finally {
      reloadInFlight.current = false
      if (isActive()) setIsReloadingLatest(false)
    }
  }
  const reloadLatest = () => {
    if (operationPending || reloadInFlight.current) return
    requestConfirmation({
      action: 'reload-draft',
      title: 'Reload draft',
      description:
        'Load the latest saved draft and discard the edits in this tab?',
      onConfirm: () => {
        void reloadConfirmed()
      },
    })
  }

  return {
    ...draft,
    ...feedback,
    publishIssues,
    visibility: publication.visibility,
    setVisibility: publication.setVisibility,
    hasPendingPublication: publication.hasPendingPublication,
    hasPendingVisibility: publication.hasPendingVisibility,
    isSaving: saving.isSaving,
    isPublishing: publication.isPublishing,
    isChangingVisibility: publication.isChangingVisibility,
    isReloadingLatest,
    canSave,
    canPublish,
    canChangeVisibility,
    save,
    publish,
    changeVisibility,
    reloadLatest,
  }
}
