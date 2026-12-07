import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { topicAuthoringApi } from '../api/topic-authoring-api'
import { TopicAuthoringStartPage } from './topic-authoring-start-page'

const state = vi.hoisted(() => ({
  authState: { status: 'AUTHENTICATED' as string, user: { id: 'author-1' } },
  refetch: vi.fn(),
  push: vi.fn(),
  create: vi.fn(),
}))

vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'LOADING',
    ERROR: 'ERROR',
    AUTHENTICATED: 'AUTHENTICATED',
    GUEST: 'GUEST',
  },
  useCurrentUserState: vi.fn(() => ({
    authState: state.authState,
    refetch: state.refetch,
  })),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: state.push }),
}))

vi.mock('../api/topic-authoring-api', () => ({
  topicAuthoringApi: { create: state.create },
}))

describe('TopicAuthoringStartPage', () => {
  beforeEach(() => {
    state.authState = {
      status: AUTH_STATE_STATUS.AUTHENTICATED,
      user: { id: 'author-1' },
    }
    state.create.mockReset()
    state.create.mockResolvedValue({ topicId: 'topic-7', revision: 0 })
    state.push.mockReset()
    vi.mocked(useCurrentUserState).mockClear()
    vi.mocked(topicAuthoringApi.create).mockClear()
  })

  it('should_require_sign_in_before_creating_a_topic', () => {
    state.authState = {
      status: AUTH_STATE_STATUS.GUEST,
      user: { id: 'author-1' },
    }
    render(<TopicAuthoringStartPage />)

    expect(
      screen.getByRole('heading', { name: 'Create a topic' })
    ).toBeVisible()
    expect(topicAuthoringApi.create).not.toHaveBeenCalled()
  })

  it('should_create_a_topic_with_an_operation_id_and_open_its_exercise_picker', async () => {
    const user = userEvent.setup()
    render(<TopicAuthoringStartPage />)

    await user.click(
      screen.getByRole('button', { name: 'Create topic and add exercises' })
    )

    expect(topicAuthoringApi.create).toHaveBeenCalledWith(expect.any(String))
    const [operationId] = state.create.mock.calls[0] as [string]
    expect(operationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    )
    expect(state.push).toHaveBeenCalledWith(
      '/learning/topics/topic-7/edit/exercises'
    )
  })

  it('should_show_create_errors_for_retry', async () => {
    const user = userEvent.setup()
    state.create.mockRejectedValueOnce(new Error('Service unavailable.'))
    render(<TopicAuthoringStartPage />)

    await user.click(
      screen.getByRole('button', { name: 'Create topic and add exercises' })
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Service unavailable.'
    )
  })
})
