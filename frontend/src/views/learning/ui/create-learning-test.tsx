'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { useCreateLearningTest } from '../model/use-create-learning-test'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningCreateSkeleton } from './skeletons/learning-create-skeleton'

export function CreateLearningTest() {
  const { authState, isCreating, error, create, retrySession } =
    useCreateLearningTest()

  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningCreateSkeleton />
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
        title='Create a Learning test'
        description='Sign in with a registered account to create and publish tests.'
      />
    )

  return (
    <main className='mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6'>
      <p className='text-muted-foreground text-sm'>Learning · authoring</p>
      <h1 className='text-3xl font-semibold'>Create a test</h1>
      <p className='text-muted-foreground max-w-2xl'>
        Start a standalone test with single-choice or text-answer questions. You
        can save incomplete drafts and publish a valid saved version when you
        are ready.
      </p>
      {error && (
        <p role='alert' className='border-destructive/40 rounded-md border p-3'>
          {error}
        </p>
      )}
      <Button disabled={isCreating} aria-busy={isCreating} onClick={create}>
        {isCreating && (
          <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        )}
        {isCreating ? 'Creating…' : 'Create test'}
      </Button>
    </main>
  )
}
