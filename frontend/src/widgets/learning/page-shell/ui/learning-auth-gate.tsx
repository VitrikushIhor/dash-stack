import type { ReactNode } from 'react'
import { LearningSignInState } from '@/entities/learning'
import { AUTH_STATE_STATUS, type AuthState } from '@/entities/user'
import { LearningPageError } from './learning-page-error'

export function LearningAuthGate({
  authState,
  onRetry,
  loading,
  signInTitle,
  signInDescription,
  children,
}: {
  authState: AuthState
  onRetry: () => void
  loading: ReactNode
  signInTitle: string
  signInDescription: string
  children: ReactNode
}) {
  if (authState.status === AUTH_STATE_STATUS.LOADING) return loading
  if (authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <LearningPageError
        title='Session unavailable'
        message={authState.message}
        reset={onRetry}
      />
    )
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title={signInTitle}
        description={signInDescription}
      />
    )
  return children
}
