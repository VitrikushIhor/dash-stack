import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LearningApiError } from '@/entities/learning'
import type { AuthState } from '@/entities/user'
import { CreateLearningTopic } from './create-learning-topic'

const mocks = vi.hoisted(() => ({
  authState: { status: 'loading' } as AuthState,
  createTopic:
    vi.fn<
      (operationId: string) => Promise<{ topicId: string; revision: number }>
    >(),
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
  topicAuthoringApi: { create: mocks.createTopic },
}))

function renderCreate() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  const tree = () => (
    <QueryClientProvider client={client}>
      <CreateLearningTopic />
    </QueryClientProvider>
  )
  const view = render(tree())
  return { ...view, rerenderCreate: () => view.rerender(tree()) }
}

describe('CreateLearningTopic', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.createTopic.mockReset()
    mocks.authState = {
      status: 'authenticated',
      user: {
        id: 'author-1',
        firstName: 'Author',
        email: 'author@example.test',
      },
    }
  })

  it('should_not_offer_creation_while_the_session_is_loading', () => {
    mocks.authState = { status: 'loading' }
    renderCreate()

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading topic creation'
    )
    expect(
      screen.queryByRole('button', { name: 'Create topic' })
    ).not.toBeInTheDocument()
    expect(mocks.createTopic).not.toHaveBeenCalled()
  })

  it('should_create_once_and_navigate_to_the_topic_draft', async () => {
    let complete:
      ((result: { topicId: string; revision: number }) => void) | undefined
    mocks.createTopic.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        })
    )
    renderCreate()

    const button = screen.getByRole('button', { name: 'Create topic' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledTimes(1))
    expect(button).toBeDisabled()

    await act(async () => complete?.({ topicId: 'created-topic', revision: 0 }))

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/topics/created-topic/edit'
      )
    )
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Opening topic…')
    fireEvent.click(button)
    expect(mocks.createTopic).toHaveBeenCalledOnce()
    expect(mocks.createTopic.mock.calls[0]?.[0]).toEqual(expect.any(String))
  })

  it('should_reuse_the_same_operation_id_after_an_uncertain_creation_failure', async () => {
    mocks.createTopic
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce({ topicId: 'created-topic', revision: 0 })
    renderCreate()

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledTimes(1))
    const operationId = mocks.createTopic.mock.calls[0]?.[0]
    expect(operationId).toEqual(expect.any(String))

    fireEvent.click(await screen.findByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledTimes(2))
    expect(mocks.createTopic.mock.calls[1]?.[0]).toBe(operationId)
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/topics/created-topic/edit'
      )
    )
  })

  it('should_issue_a_new_operation_id_after_the_previous_receipt_expires', async () => {
    mocks.createTopic
      .mockRejectedValueOnce(
        new LearningApiError(
          'Learning operation receipt has expired',
          'LEARNING_RECEIPT_EXPIRED'
        )
      )
      .mockResolvedValueOnce({ topicId: 'created-topic', revision: 0 })
    renderCreate()

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledOnce())
    const expiredOperationId = mocks.createTopic.mock.calls[0]?.[0]

    fireEvent.click(await screen.findByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledTimes(2))

    expect(mocks.createTopic.mock.calls[1]?.[0]).not.toBe(expiredOperationId)
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/topics/created-topic/edit'
      )
    )
  })

  it('should_not_navigate_the_new_actor_after_the_previous_actor_creation_finishes', async () => {
    let complete:
      ((result: { topicId: string; revision: number }) => void) | undefined
    mocks.createTopic.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        })
    )
    const view = renderCreate()

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledOnce())
    const firstOperationId = mocks.createTopic.mock.calls[0]?.[0]

    mocks.authState = {
      status: 'authenticated',
      user: {
        id: 'author-2',
        firstName: 'Another author',
        email: 'another-author@example.test',
      },
    }
    view.rerenderCreate()
    await act(async () =>
      complete?.({ topicId: 'first-actor-topic', revision: 0 })
    )

    expect(mocks.push).not.toHaveBeenCalled()
    mocks.createTopic.mockResolvedValueOnce({
      topicId: 'second-actor-topic',
      revision: 0,
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Create topic' }))
    await waitFor(() => expect(mocks.createTopic).toHaveBeenCalledTimes(2))
    expect(mocks.createTopic.mock.calls[1]?.[0]).not.toBe(firstOperationId)
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/topics/second-actor-topic/edit'
      )
    )
  })
})
