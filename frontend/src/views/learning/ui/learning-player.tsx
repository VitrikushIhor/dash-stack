'use client'

import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningPlayerSession } from './learning-player-session'
import { LearningPlayerSkeleton } from './skeletons/learning-player-skeleton'

export function LearningPlayer({
  testId,
  topicId,
}: {
  testId: string
  topicId?: string
}) {
  const session = useCurrentUserState()
  const { authState } = session
  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningPlayerSkeleton />
  if (authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )
  }
  const principal =
    authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? authState.user.id
      : 'guest'
  return (
    <LearningPlayerSession
      key={`${topicId ?? 'standalone'}:${testId}:${principal}`}
      testId={testId}
      topicId={topicId}
      session={session}
    />
  )
}
