import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type LearningTopicPlayerContent } from '@/entities/learning'
import { LearningTopicPage } from './learning-topic-page'

const currentUser = vi.hoisted(() => ({
  value: { status: 'GUEST' } as
    { status: 'GUEST' } | { status: 'AUTHENTICATED'; user: { id: string } },
  refetch: vi.fn(),
}))

vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'LOADING',
    ERROR: 'ERROR',
    AUTHENTICATED: 'AUTHENTICATED',
    GUEST: 'GUEST',
  },
  useCurrentUserState: () => ({
    authState: currentUser.value,
    refetch: currentUser.refetch,
  }),
}))

const content = {
  schemaVersion: 1,
  title: 'Future forms',
  description: 'Learn how to talk about the future.',
  englishLevel: 'B1',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Use will for predictions.' }],
      },
    ],
  },
  exercises: [
    {
      testId: 'test-1',
      position: 0,
      title: 'Exercise 1',
      description: 'Practice future forms.',
      englishLevel: 'B1',
      versionNumber: 1,
      status: 'AVAILABLE',
    },
    {
      testId: 'test-2',
      position: 1,
      title: null,
      description: null,
      englishLevel: null,
      versionNumber: null,
      status: 'RESTRICTED',
    },
  ],
} satisfies LearningTopicPlayerContent

describe('LearningTopicPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    currentUser.value = { status: 'GUEST' }
  })

  function stubTopicOpening(viewerCanEdit = false) {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'topic-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 4,
              content,
              viewerCanEdit,
            },
          },
        })
      )
    vi.stubGlobal('fetch', fetch)
    return fetch
  }

  it('should_show_edit_topic_link_when_the_viewer_can_edit', async () => {
    stubTopicOpening(true)
    render(<LearningTopicPage topicId='topic-1' />)

    expect(
      await screen.findByRole('link', { name: 'Edit topic' })
    ).toHaveAttribute('href', '/learning/topics/topic-1/edit')
  })

  it('should_hide_edit_topic_link_when_the_viewer_cannot_edit', async () => {
    stubTopicOpening(false)
    render(<LearningTopicPage topicId='topic-1' />)

    await screen.findByRole('heading', { name: 'Future forms' })
    expect(screen.queryByRole('link', { name: 'Edit topic' })).toBeNull()
  })

  it('should_link_back_to_all_topics', async () => {
    stubTopicOpening(false)
    render(<LearningTopicPage topicId='topic-1' />)

    expect(
      await screen.findByRole('link', { name: 'All topics' })
    ).toHaveAttribute('href', '/learning/topics')
  })

  it('should_list_available_exercises_without_linking_restricted_ones', async () => {
    stubTopicOpening()
    render(<LearningTopicPage topicId='topic-1' />)

    expect(
      await screen.findByRole('heading', { name: 'Future forms' })
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Start exercise' })
    ).toHaveAttribute('href', '/learning/topics/topic-1/exercises/test-1')
    expect(
      screen.getByRole('button', { name: 'Temporarily unavailable' })
    ).toBeDisabled()
    expect(
      screen.queryByRole('link', { name: 'Exercise 2' })
    ).not.toBeInTheDocument()
  })

  it('should_mark_restricted_exercises_with_a_pill_and_show_the_topic_level', async () => {
    stubTopicOpening()
    render(<LearningTopicPage topicId='topic-1' />)

    await screen.findByRole('heading', { name: 'Future forms' })

    expect(screen.getByText('Restricted')).toBeInTheDocument()
    expect(screen.getByText('English level:')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Edit topic' })
    ).not.toBeInTheDocument()
  })

  it('should_switch_between_materials_and_exercises_without_reopening_the_topic', async () => {
    const fetch = stubTopicOpening()
    const user = userEvent.setup()
    render(<LearningTopicPage topicId='topic-1' />)

    await screen.findByRole('heading', { name: 'Future forms' })
    await user.click(screen.getByRole('tab', { name: 'Materials' }))
    expect(screen.getByText('Use will for predictions.')).toBeVisible()
    await user.click(screen.getByRole('tab', { name: 'Exercises' }))
    expect(screen.getByRole('link', { name: 'Start exercise' })).toBeVisible()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  })

  it('should_discard_the_previous_principals_topic_content_when_the_session_changes', async () => {
    let finishSecondOpen: (response: Response) => void = () => {
      throw new Error('The second topic open has not started.')
    }
    const secondOpen = new Promise<Response>((resolve) => {
      finishSecondOpen = resolve
    })
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'guest-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 4,
              viewerCanEdit: false,
              content,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'owner-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockImplementationOnce(() => secondOpen)
    vi.stubGlobal('fetch', fetch)
    const { rerender } = render(<LearningTopicPage topicId='topic-1' />)
    await screen.findByRole('heading', { name: 'Future forms' })

    currentUser.value = {
      status: 'AUTHENTICATED',
      user: { id: 'topic-owner' },
    }
    rerender(<LearningTopicPage topicId='topic-1' />)

    expect(await screen.findByLabelText('Loading topic')).toBeVisible()
    expect(
      screen.queryByText('Learn how to talk about the future.')
    ).not.toBeInTheDocument()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4))
    finishSecondOpen(
      Response.json({
        data: {
          openLearningTopic: {
            topicId: 'topic-1',
            versionNumber: 5,
            viewerCanEdit: false,
            content: { ...content, title: 'Owner topic version' },
          },
        },
      })
    )
    expect(
      await screen.findByRole('heading', { name: 'Owner topic version' })
    ).toBeVisible()
  })
})
