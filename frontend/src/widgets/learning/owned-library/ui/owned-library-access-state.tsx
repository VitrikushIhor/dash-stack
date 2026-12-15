'use client'

import { ErrorFallback } from '@/shared/ui/error-state'
import {
  LearningCatalogSkeleton,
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
    return <LearningCatalogSkeleton resource={`your ${noun}s`} />
  }
  if (authState.status === AUTH_STATE_STATUS.ERROR) {
    return (
      <main className='mx-auto max-w-7xl px-4 py-8 sm:px-8'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={onRetry}
        />
      </main>
    )
  }
  return <LearningSignInState title={title} description={signInDescription} />
}
