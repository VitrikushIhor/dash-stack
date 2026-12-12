import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthState } from '@/entities/user'
import { CreateLearningTest } from './create-learning-test'

const mocks = vi.hoisted(() => ({
  authState: { status: 'loading' } as AuthState,
  createTest: vi.fn<() => Promise<{ testId: string; revision: number }>>(),
  push: vi.fn<(href: string) => void>(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'loading',
    GUEST: 'guest',
    AUTHENTICATED: 'authenticated',
    ERROR: 'error',
  },
  useCurrentUserState: () => ({ authState: mocks.authState, refetch: vi.fn() }),
}))
vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  learningApi: { createTest: mocks.createTest },
}))

function renderCreate() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <CreateLearningTest />
    </QueryClientProvider>
  )
}

describe('CreateLearningTest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createTest.mockReset()
    mocks.authState = {
      status: 'authenticated',
      user: {
        id: 'author-1',
        firstName: 'Author',
        email: 'author@example.test',
      },
    }
  })

  it('should_show_a_skeleton_without_creation_actions_while_the_session_is_loading', () => {
    mocks.authState = { status: 'loading' }
    renderCreate()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading test creation'
    )
    expect(
      screen.queryByRole('button', { name: 'Create test' })
    ).not.toBeInTheDocument()
    expect(mocks.createTest).not.toHaveBeenCalled()
  })

  it('should_create_once_and_navigate_to_the_returned_test', async () => {
    let complete:
      ((result: { testId: string; revision: number }) => void) | undefined
    mocks.createTest.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        })
    )
    renderCreate()
    const button = screen.getByRole('button', { name: 'Create test' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(mocks.createTest).toHaveBeenCalledTimes(1))
    expect(button).toBeDisabled()

    await act(async () => {
      complete?.({ testId: 'created-test', revision: 0 })
    })

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/tests/created-test/edit'
      )
    )
  })

  it('should_not_redirect_after_the_creation_page_has_been_left', async () => {
    let complete:
      ((result: { testId: string; revision: number }) => void) | undefined
    mocks.createTest.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        })
    )
    const { unmount } = renderCreate()
    fireEvent.click(screen.getByRole('button', { name: 'Create test' }))
    await waitFor(() => expect(mocks.createTest).toHaveBeenCalledTimes(1))
    unmount()

    await act(async () => {
      complete?.({ testId: 'created-test', revision: 0 })
    })

    expect(mocks.push).not.toHaveBeenCalled()
  })
})
