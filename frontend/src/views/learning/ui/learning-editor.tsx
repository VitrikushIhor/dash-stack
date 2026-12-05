'use client'

import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { learningErrorMessage } from '../model/learning-errors'
import { useLearningEditorPage } from '../model/use-learning-editor-page'
import { LearningEditorForm } from './learning-editor-form'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningEditorSkeleton } from './skeletons/learning-editor-skeleton'

export function LearningEditor({ testId }: { testId: string }) {
  const {
    authState,
    actorId,
    draft,
    isLoading,
    error: loadError,
    loadLatest,
    retry,
    retrySession,
  } = useLearningEditorPage(testId)
  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningEditorSkeleton />
  if (authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={retrySession}
        />
      </main>
    )
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='Sign in to edit this test'
        description='Only the test author can change its draft.'
      />
    )
  if (isLoading) return <LearningEditorSkeleton />
  if (!draft)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Draft unavailable'
          message={learningErrorMessage(loadError)}
          reset={retry}
        />
      </main>
    )
  return (
    <LearningEditorForm
      key={`${actorId}:${testId}`}
      testId={testId}
      initialDraft={draft}
      loadLatest={loadLatest}
    />
  )
}
