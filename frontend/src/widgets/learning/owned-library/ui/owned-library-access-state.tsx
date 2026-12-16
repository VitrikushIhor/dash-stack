'use client'

import {
  LearningCatalogPageSkeleton,
  LearningErrorState,
  LearningSignInState,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, type AuthState } from '@/entities/user'

export function OwnedLibraryAccessState({
  noun,
  authState,
  onRetry,
  title,
  signInDescription,
}: {
  readonly noun: string
  readonly authState: Exclude<
    AuthState,
    { status: typeof AUTH_STATE_STATUS.AUTHENTICATED }
  >
  readonly onRetry: () => void
  readonly title: string
  readonly signInDescription: string
}) {
  if (authState.status === AUTH_STATE_STATUS.LOADING) {
    return <LearningCatalogPageSkeleton resource={`your ${noun}s`} />
  }
  if (authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningErrorState
          title='Session unavailable'
          message={authState.message}
          reset={onRetry}
        />
      </main>
    )
  }
  return <LearningSignInState title={title} description={signInDescription} />
}
