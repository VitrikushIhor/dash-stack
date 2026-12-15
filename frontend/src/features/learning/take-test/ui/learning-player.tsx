'use client'

import { LearningErrorState } from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningPlayerSession } from './learning-player-session'
import { LearningPlayerSkeleton } from './learning-player-skeleton'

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
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningErrorState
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
