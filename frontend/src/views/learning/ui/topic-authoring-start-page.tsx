'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { topicAuthoringApi } from '../api/topic-authoring-api'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTopicCatalogSkeleton } from './skeletons/learning-topic-catalog-skeleton'

function createOperationId(): string {
  return globalThis.crypto.randomUUID()
}

export function TopicAuthoringStartPage() {
  const session = useCurrentUserState()
  const router = useRouter()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  if (session.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicCatalogSkeleton label='topic authoring' />
  if (session.authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-4xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  if (session.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='Create a topic'
        description='Sign in to create a topic and add exercises.'
      />
    )

  async function createTopic() {
    setIsCreating(true)
    setErrorMessage(null)
    try {
      const topic = await topicAuthoringApi.create(createOperationId())
      router.push(
        `/learning/topics/${encodeURIComponent(topic.topicId)}/edit/exercises`
      )
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'The topic could not be created.'
      setErrorMessage(message)
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
      <p className='text-muted-foreground text-sm'>Learning</p>
      <h1 className='text-3xl font-semibold'>Create a topic</h1>
      <p className='text-muted-foreground max-w-2xl'>
        Start a private topic draft, then choose standalone tests to copy as
        exercises.
      </p>
      {errorMessage && (
        <p role='alert' className='text-destructive text-sm'>
          {errorMessage}
        </p>
      )}
      <Button disabled={isCreating} onClick={() => void createTopic()}>
        {isCreating ? 'Creating…' : 'Create topic and add exercises'}
      </Button>
    </main>
  )
}
