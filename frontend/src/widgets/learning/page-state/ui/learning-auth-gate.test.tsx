import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, type AuthState } from '@/entities/user'
import { LearningAuthGate } from './learning-auth-gate'

function renderGate(authState: AuthState, onRetry = vi.fn()) {
  render(
    <LearningAuthGate
      authState={authState}
      onRetry={onRetry}
      loading={<p>Loading page</p>}
      signInTitle='Sign in to continue'
      signInDescription='Only signed-in learners can open this page.'
    >
      <p>Protected content</p>
    </LearningAuthGate>
  )
  return onRetry
}

describe('LearningAuthGate', () => {
  it('should render the loading slot while the session is loading', () => {
    renderGate({ status: AUTH_STATE_STATUS.LOADING })

    expect(screen.getByText('Loading page')).toBeInTheDocument()
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })

  it('should offer a retry when the session failed to load', async () => {
    const onRetry = renderGate({
      status: AUTH_STATE_STATUS.ERROR,
      message: 'Session lookup failed',
    })

    expect(screen.getByText('Session lookup failed')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('should ask guests to sign in', () => {
    renderGate({ status: AUTH_STATE_STATUS.GUEST })

    expect(
      screen.getByRole('heading', { name: 'Sign in to continue' })
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })

  it('should render children for an authenticated user', () => {
    renderGate({
      status: AUTH_STATE_STATUS.AUTHENTICATED,
      user: { id: 'user-1', firstName: 'Ihor', email: 'ihor@example.com' },
    })

    expect(screen.getByText('Protected content')).toBeInTheDocument()
  })
})
