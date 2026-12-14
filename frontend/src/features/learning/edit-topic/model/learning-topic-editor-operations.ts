import {
  LearningApiError,
  type TopicExerciseRemovalChoice,
  type TopicExerciseRemovalResult,
  isDefinitiveLearningFailure,
  isLearningOperationTerminal,
  type topicAuthoringApi,
} from '@/entities/learning'

export type TopicDraftView = Awaited<
  ReturnType<typeof topicAuthoringApi.getDraft>
>
export type CopySource = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>['items'][number]
export type CopyOperation = {
  source: CopySource
  operationId: string
  expectedTopicRevision: number
}
export type RemovalOperation = {
  testId: string
  choice: TopicExerciseRemovalChoice
  operationId: string
  expectedRevision: number
}
export type RestorationOperation = {
  testId: string
  operationId: string
  expectedRevision: number
}
type Feedback = {
  error: string | null
  conflicted: boolean
  accessDenied: boolean
}
export const initialFeedback: Feedback = {
  error: null,
  conflicted: false,
  accessDenied: false,
}

export const REMOVAL_SUCCESS_MESSAGE = {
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

export function endsPendingOperation(error: unknown): boolean {
  if (!(error instanceof LearningApiError) || error.code === 'UNAUTHORIZED')
    return false
  return (
    isDefinitiveLearningFailure(error) || isLearningOperationTerminal(error)
  )
}

export function isSameCopySource(left: CopySource, right: CopySource): boolean {
  return (
    left.testId === right.testId &&
    left.snapshot === right.snapshot &&
    left.revision === right.revision
  )
}

export function navigationWarning(
  hasPendingPublication: boolean,
  hasPendingCopy: boolean,
  hasPendingRestoration: boolean
): string {
  if (hasPendingPublication) return NAVIGATION_WARNING.PUBLICATION
  if (hasPendingCopy) return NAVIGATION_WARNING.COPY
  if (hasPendingRestoration) return NAVIGATION_WARNING.RESTORATION
  return NAVIGATION_WARNING.UNSAVED
}

export type TopicEditorGuardInput = {
  dirty: boolean
  operationPending: boolean
  accessDenied: boolean
  conflicted: boolean
  hasPendingPublication: boolean
  hasPendingCopy: boolean
  hasPendingRemoval: boolean
  hasPendingRestoration: boolean
}

export function topicEditorGuards(input: TopicEditorGuardInput) {
  const {
    dirty,
    operationPending,
    accessDenied,
    conflicted,
    hasPendingPublication,
    hasPendingCopy,
    hasPendingRemoval,
    hasPendingRestoration,
  } = input
  const editingBlocked =
    operationPending ||
    accessDenied ||
    conflicted ||
    hasPendingCopy ||
    hasPendingRemoval ||
    hasPendingRestoration
  return {
    canSave: dirty && !editingBlocked && !hasPendingPublication,
    canPublish: !editingBlocked && (hasPendingPublication || !dirty),
    copyBlocked: operationPending || hasPendingPublication || hasPendingRemoval,
    removalBlocked:
      operationPending || hasPendingPublication || hasPendingCopy || conflicted,
    restorationBlocked:
      operationPending ||
      dirty ||
      hasPendingPublication ||
      hasPendingCopy ||
      hasPendingRemoval ||
      conflicted,
    hasUnfinishedWork:
      dirty ||
      operationPending ||
      hasPendingPublication ||
      hasPendingCopy ||
      hasPendingRemoval ||
      hasPendingRestoration,
  }
}
