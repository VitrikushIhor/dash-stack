import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type LearningAnswer,
  type LearningPlayerContent,
  type LearningResult,
  documentFromText,
} from '@/entities/learning'
import type { AuthState } from '@/entities/user'
import { LearningPlayer } from './learning-player'

const mocks = vi.hoisted(() => ({
  authState: { status: 'guest' } as AuthState,
  issueOpeningTicket: vi.fn<(testId: string) => Promise<{ ticket: string }>>(),
  openTest: vi.fn<
    (
      testId: string,
      ticket: string
    ) => Promise<{
      openingId: string
      openingCapability: string | null
      expiresAt: string
      sourceAttribution: { displayName: string; avatarKey: string | null }
      content: LearningPlayerContent
    }>
  >(),
  issueSubmissionTicket:
    vi.fn<
      (
        openingId: string,
        answers: readonly LearningAnswer[]
      ) => Promise<{ ticket: string }>
    >(),
  submitTest:
    vi.fn<
      (
        openingId: string,
        ticket: string,
        answers: readonly LearningAnswer[],
        capability?: string
      ) => Promise<LearningResult>
    >(),
}))

const expiresAt = new Date(Date.now() + 60_000).toISOString()

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'loading',
    GUEST: 'guest',
    AUTHENTICATED: 'authenticated',
    ERROR: 'error',
  },
  useCurrentUserState: () => ({
    authState: mocks.authState,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  LearningApiError: class LearningApiError extends Error {
    constructor(
      message: string,
      readonly code?: string
    ) {
      super(message)
    }
  },
  learningApi: {
    issueOpeningTicket: mocks.issueOpeningTicket,
    openTest: mocks.openTest,
    issueSubmissionTicket: mocks.issueSubmissionTicket,
    submitTest: mocks.submitTest,
  },
}))

const content = {
  schemaVersion: 1,
  title: 'Mixed gaps',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: '',
      instruction: { schemaVersion: 1, type: 'doc', content: [] },
      material: { schemaVersion: 1, type: 'doc', content: [] },
      questions: [
        {
          questionId: 'question-1',
          kind: 'GAPS',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'I ' },
                  { type: 'gap', gapId: 'gap-text' },
                  { type: 'text', text: ' at home if I ' },
                  { type: 'gap', gapId: 'gap-select' },
                  { type: 'text', text: ' time.' },
                ],
              },
            ],
          },
          configuration: {
            gaps: [
              { gapId: 'gap-text', mode: 'TEXT' },
              {
                gapId: 'gap-select',
                mode: 'SELECT',
                options: [
                  {
                    optionId: 'option-have',
                    label: documentFromText('have'),
                  },
                  {
                    optionId: 'option-had',
                    label: documentFromText('had'),
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

const result = {
  attemptId: 'attempt-1',
  resultCapability: null,
  submittedAt: new Date().toISOString(),
  expiresAt,
  content,
  score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'GAPS',
      gaps: [
        {
          gapId: 'gap-select',
          mode: 'SELECT',
          selectedOptionId: 'option-had',
          correctOptionId: 'option-had',
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          gapId: 'gap-text',
          mode: 'TEXT',
          text: 'would stay',
          acceptedAnswers: ['would stay'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
      ],
      earnedPoints: 2,
      maxPoints: 2,
      explanation: null,
    },
  ],
} satisfies LearningResult

function renderPlayer() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  return render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={client}>
        <LearningPlayer testId='test-1' />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
}

describe('LearningPlayer GAPS submission', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.authState = { status: 'guest' }
    mocks.issueOpeningTicket.mockResolvedValue({ ticket: 'opening-ticket' })
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'opening-capability',
      expiresAt,
      sourceAttribution: { displayName: 'Exercise author', avatarKey: null },
      content,
    })
    mocks.issueSubmissionTicket.mockResolvedValue({
      ticket: 'submission-ticket',
    })
    mocks.submitTest.mockResolvedValue(result)
  })

  it('should_submit_each_gap_answer_and_show_per_gap_results', async () => {
    renderPlayer()
    const textGap = await screen.findByRole('textbox', {
      name: 'Answer for gap 1 in question 1',
    })
    fireEvent.change(textGap, { target: { value: 'would stay' } })
    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Answer for gap 2 in question 1',
      })
    )
    fireEvent.click(screen.getByRole('option', { name: 'had' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    const answers: LearningAnswer[] = [
      {
        questionId: 'question-1',
        kind: 'GAPS',
        gaps: [
          { gapId: 'gap-text', mode: 'TEXT', text: 'would stay' },
          {
            gapId: 'gap-select',
            mode: 'SELECT',
            selectedOptionId: 'option-had',
          },
        ],
      },
    ]
    await waitFor(() =>
      expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
        'opening-1',
        answers
      )
    )
    expect(mocks.submitTest).toHaveBeenCalledWith(
      'opening-1',
      'submission-ticket',
      answers,
      'opening-capability'
    )
    expect(
      await screen.findByRole('heading', { name: '2 / 2 points', level: 2 })
    ).toBeInTheDocument()
    expect(screen.getByText(/Gap 1: would stay · Correct/u)).toBeInTheDocument()
    expect(screen.getByText(/Gap 2: had · Correct/u)).toBeInTheDocument()
  })

  it('should_count_gap_answer_length_and_name_the_gap_that_blocks_submission', async () => {
    renderPlayer()
    const textGap = await screen.findByRole('textbox', {
      name: 'Answer for gap 1 in question 1',
    })
    fireEvent.change(textGap, { target: { value: 'would stay' } })
    expect(screen.getByText('10/500')).toBeInTheDocument()

    fireEvent.change(textGap, { target: { value: '😀'.repeat(501) } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Maximum length exceeded'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText(
        'Answer for gap 1 in question 1 must be 500 characters or fewer.'
      )
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
  })

  it('should_render_gap_controls_inside_list_item_paragraphs', async () => {
    const question = content.groups[0]?.questions[0]
    if (!question || question.kind !== 'GAPS')
      throw new Error('Expected a GAPS player question')
    const playerContent: LearningPlayerContent = {
      ...content,
      groups: [
        {
          ...content.groups[0]!,
          questions: [
            {
              ...question,
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'bulletList',
                    content: [
                      {
                        type: 'listItem',
                        content: [
                          {
                            type: 'paragraph',
                            content: [
                              { type: 'text', text: 'I ' },
                              { type: 'gap', gapId: 'gap-text' },
                              { type: 'text', text: ' at home.' },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  {
                    type: 'orderedList',
                    content: [
                      {
                        type: 'listItem',
                        content: [
                          {
                            type: 'paragraph',
                            content: [{ type: 'text', text: 'Second item.' }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValueOnce({
      openingId: 'opening-1',
      openingCapability: 'opening-capability',
      expiresAt,
      sourceAttribution: { displayName: 'Exercise author', avatarKey: null },
      content: playerContent,
    })

    renderPlayer()

    expect(
      await screen.findByRole('textbox', {
        name: 'Answer for gap 1 in question 1',
      })
    ).toBeInTheDocument()
    const lists = screen.getAllByRole('list')
    expect(lists).toHaveLength(2)
    expect(lists[0]?.textContent).toContain('I ')
    expect(lists[0]?.textContent).toContain('at home.')
    expect(lists[0]).toHaveClass('list-disc')
    expect(lists[1]).toHaveClass('list-decimal')
    expect(lists[1]).toHaveTextContent('Second item.')
  })
})
