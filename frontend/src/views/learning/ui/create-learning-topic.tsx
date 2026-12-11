'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { useCreateLearningTopic } from '../model/use-create-learning-topic'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTopicCreateSkeleton } from './skeletons/learning-topic-create-skeleton'

function createButtonLabel(isCreating: boolean, isNavigating: boolean): string {
  if (isNavigating) return 'Opening topic…'
  return isCreating ? 'Creating…' : 'Create topic'
}

export function CreateLearningTopic() {
  const { authState, isCreating, isNavigating, create, retrySession } =
    useCreateLearningTopic()

  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicCreateSkeleton />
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
        title='Create a Learning topic'
        description='Sign in with a registered account to create and publish topics.'
      />
    )

  return (
    <main className='mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6'>
      <p className='text-muted-foreground text-sm'>Learning · authoring</p>
      <h1 className='text-3xl font-semibold'>Create a topic</h1>
      <p className='text-muted-foreground max-w-2xl'>
        A topic combines learning materials with exercises copied into your own
        library. Creating it starts a private draft; learners only see published
        versions.
      </p>
      <Button
        disabled={isCreating || isNavigating}
        aria-busy={isCreating || isNavigating}
        onClick={create}
      >
        {(isCreating || isNavigating) && (
          <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        )}
        {createButtonLabel(isCreating, isNavigating)}
      </Button>
    </main>
  )
}
