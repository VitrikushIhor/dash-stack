'use client'

import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import {
  isLearningAccessDenied,
  learningErrorMessage,
} from '../model/learning-errors'
import { useLearningTopicEditorPage } from '../model/use-learning-topic-editor-page'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTopicEditorForm } from './learning-topic-editor-form'
import { LearningTopicEditorSkeleton } from './skeletons/learning-topic-editor-skeleton'

export function LearningTopicEditor({ topicId }: { topicId: string }) {
  const {
    authState,
    actorId,
    draft,
    isLoading,
    error,
    loadLatest,
    retry,
    retrySession,
  } = useLearningTopicEditorPage(topicId)

  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicEditorSkeleton />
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
        title='Sign in to edit this topic'
        description='Only the topic author can change its draft.'
      />
    )
  if (isLearningAccessDenied(error))
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Topic draft unavailable'
          message={learningErrorMessage(error)}
          reset={retry}
        />
      </main>
    )
  if (isLoading) return <LearningTopicEditorSkeleton />
  if (!draft || draft.topicId !== topicId)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Topic draft unavailable'
          message={
            draft
              ? 'The loaded draft did not match this topic. Retry before editing.'
              : learningErrorMessage(error)
          }
          reset={retry}
        />
      </main>
    )

  return (
    <LearningTopicEditorForm
      key={`${actorId}:${topicId}`}
      topicId={topicId}
      actorId={authState.user.id}
      initialDraft={draft}
      loadLatest={loadLatest}
    />
  )
}
