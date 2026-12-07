import { StrictMode } from 'react'
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthState } from '@/entities/user'
import { type LearningAnswer, LearningApiError } from '../api/learning-api'
import type {
  LearningPlayerContent,
  LearningResult,
} from '../model/learning-content'
import {
  isLearningOperationTerminal,
  isLearningReceiptExpired,
} from '../model/learning-errors'
import { LearningPlayer } from './learning-player'

type OpenedTest = {
  openingId: string
  openingCapability: string | null
  expiresAt: string
  content: LearningPlayerContent
}

const mocks = vi.hoisted(() => ({
  authState: { status: 'guest' } as AuthState,
  issueOpeningTicket: vi.fn<(testId: string) => Promise<{ ticket: string }>>(),
  openTest: vi.fn<(testId: string, ticket: string) => Promise<OpenedTest>>(),
  issueExerciseOpeningTicket:
    vi.fn<(topicId: string, testId: string) => Promise<{ ticket: string }>>(),
  openExercise:
    vi.fn<
      (topicId: string, testId: string, ticket: string) => Promise<OpenedTest>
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
  push: vi.fn<(path: string) => void>(),
}))

const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1_000).toISOString()

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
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
vi.mock('../api/learning-api', () => ({
  LearningApiError: class LearningApiError extends Error {
    constructor(
      message: string,
      readonly code?: string
    ) {
      super(message)
      this.name = 'LearningApiError'
    }
  },
  learningApi: {
    issueOpeningTicket: mocks.issueOpeningTicket,
    openTest: mocks.openTest,
    issueExerciseOpeningTicket: mocks.issueExerciseOpeningTicket,
    openExercise: mocks.openExercise,
    issueSubmissionTicket: mocks.issueSubmissionTicket,
    submitTest: mocks.submitTest,
  },
}))

const playerContent = {
  schemaVersion: 1,
  title: 'Starter test',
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
          kind: 'SINGLE_CHOICE',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Choose one' }],
              },
            ],
          },
          options: [
            {
              optionId: 'option-1',
              label: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'First' }],
                  },
                ],
              },
            },
            {
              optionId: 'option-2',
              label: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Second' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

const multipleChoiceContent = {
  schemaVersion: 1,
  title: 'Multiple choice test',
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
          kind: 'MULTIPLE_CHOICE',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Choose all correct answers' }],
              },
            ],
          },
          options: [
            {
              optionId: 'option-1',
              label: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'First' }],
                  },
                ],
              },
            },
            {
              optionId: 'option-2',
              label: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Second' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

const textContent = {
  schemaVersion: 1,
  title: 'Text test',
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
          kind: 'TEXT',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Write the answer' }],
              },
            ],
          },
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

const gapsContent = {
  schemaVersion: 1,
  title: 'Mixed gaps test',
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
                  { type: 'text', text: ' and ' },
                  { type: 'gap', gapId: 'gap-select' },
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
                    optionId: 'option-1',
                    label: {
                      schemaVersion: 1,
                      type: 'doc',
                      content: [
                        {
                          type: 'paragraph',
                          content: [{ type: 'text', text: 'work' }],
                        },
                      ],
                    },
                  },
                  {
                    optionId: 'option-2',
                    label: {
                      schemaVersion: 1,
                      type: 'doc',
                      content: [
                        {
                          type: 'paragraph',
                          content: [{ type: 'text', text: 'rest' }],
                        },
                      ],
                    },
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

const matchingContent = {
  schemaVersion: 1,
  title: 'Matching test',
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
          kind: 'MATCHING',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Match each item' }],
              },
            ],
          },
          configuration: {
            left: [
              {
                elementId: 'left-1',
                label: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'One' }],
                    },
                  ],
                },
              },
              {
                elementId: 'left-2',
                label: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'Two' }],
                    },
                  ],
                },
              },
            ],
            right: [
              {
                elementId: 'right-1',
                label: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'First' }],
                    },
                  ],
                },
              },
              {
                elementId: 'right-2',
                label: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'Second' }],
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

const submittedResult = {
  attemptId: 'attempt-1',
  resultCapability: 'guest-result-capability',
  submittedAt: new Date().toISOString(),
  expiresAt,
  content: playerContent,
  score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'SINGLE_CHOICE',
      selectedOptionId: 'option-1',
      correctOptionId: 'option-1',
      isCorrect: true,
      earnedPoints: 1,
      maxPoints: 1,
      explanation: null,
    },
  ],
} satisfies LearningResult

const multipleChoiceResult = {
  attemptId: 'attempt-multiple-choice',
  resultCapability: 'guest-result-capability',
  submittedAt: new Date().toISOString(),
  expiresAt,
  content: multipleChoiceContent,
  score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'MULTIPLE_CHOICE',
      selectedOptionIds: ['option-1', 'option-2'],
      correctOptionIds: ['option-1', 'option-2'],
      isCorrect: true,
      earnedPoints: 1,
      maxPoints: 1,
      explanation: null,
    },
  ],
} satisfies LearningResult

const textResult = {
  attemptId: 'attempt-text',
  resultCapability: 'guest-result-capability',
  submittedAt: new Date().toISOString(),
  expiresAt,
  content: textContent,
  score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'TEXT',
      text: 'Answer 😀',
      acceptedAnswers: ['answer 😀'],
      isCorrect: true,
      earnedPoints: 1,
      maxPoints: 1,
      explanation: null,
    },
  ],
} satisfies LearningResult

const gapsResult = {
  attemptId: 'attempt-gaps',
  resultCapability: 'guest-result-capability',
  submittedAt: new Date().toISOString(),
  expiresAt,
  content: gapsContent,
  score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'GAPS',
      gaps: [
        {
          gapId: 'gap-text',
          mode: 'TEXT',
          text: 'worked',
          acceptedAnswers: ['worked'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          gapId: 'gap-select',
          mode: 'SELECT',
          selectedOptionId: 'option-1',
          correctOptionId: 'option-1',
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

const matchingResult = {
  attemptId: 'attempt-matching',
  resultCapability: 'guest-result-capability',
  submittedAt: new Date().toISOString(),
  expiresAt,
  content: matchingContent,
  score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'MATCHING',
      pairs: [
        {
          leftId: 'left-1',
          selectedRightId: 'right-1',
          correctRightId: 'right-1',
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          leftId: 'left-2',
          selectedRightId: null,
          correctRightId: 'right-2',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
      earnedPoints: 1,
      maxPoints: 2,
      explanation: null,
    },
  ],
} satisfies LearningResult

function renderPlayer(topicId?: string) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  const view = render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={client}>
        <LearningPlayer testId='test-1' topicId={topicId} />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
  return { ...view, client }
}

describe('LearningPlayer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.authState = { status: 'guest' }
    mocks.submitTest.mockReset()
    mocks.issueOpeningTicket.mockResolvedValue({ ticket: 'opening-ticket' })
    mocks.issueExerciseOpeningTicket.mockResolvedValue({
      ticket: 'topic-exercise-opening-ticket',
    })
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: playerContent,
    })
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: playerContent,
    })
    mocks.issueSubmissionTicket.mockResolvedValue({
      ticket: 'submission-ticket',
    })
    mocks.submitTest
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(submittedResult)
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  })

  it('should_hide_answer_keys_and_retry_the_same_submission_snapshot', async () => {
    renderPlayer()
    expect(await screen.findByText(/Choose one/u)).toBeInTheDocument()
    expect(screen.queryByText('Correct answer:')).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByRole('alert')
    expect(toast.error).toHaveBeenCalledWith('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      {
        questionId: 'question-1',
        kind: 'SINGLE_CHOICE',
        selectedOptionId: 'option-1',
      },
    ])
    expect(mocks.submitTest).toHaveBeenNthCalledWith(
      1,
      'opening-1',
      'submission-ticket',
      [
        {
          questionId: 'question-1',
          kind: 'SINGLE_CHOICE',
          selectedOptionId: 'option-1',
        },
      ],
      'guest-opening-capability'
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    await waitFor(() =>
      expect(screen.getByText('1 / 1 points')).toBeInTheDocument()
    )
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(screen.getByText('Correct answer: First')).toBeInTheDocument()
  })

  it('should_submit_multiple_choice_answers_in_a_topic_exercise', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: multipleChoiceContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(multipleChoiceResult)

    renderPlayer('topic-1')
    expect(
      await screen.findByText(/Choose all correct answers/u)
    ).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('A. First'))
    fireEvent.click(screen.getByLabelText('B. Second'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      {
        questionId: 'question-1',
        kind: 'MULTIPLE_CHOICE',
        selectedOptionIds: ['option-1', 'option-2'],
      },
    ])

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await screen.findByText('1 / 1 points')).toBeInTheDocument()
    expect(
      screen.getByText('Your answers: First · Second · Correct')
    ).toBeInTheDocument()
    expect(
      screen.getByText('Correct answers: First · Second')
    ).toBeInTheDocument()
  })

  it('should_submit_no_multiple_choice_options_after_the_learner_unchecks_all', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: multipleChoiceContent,
    })

    renderPlayer('topic-1')
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      {
        questionId: 'question-1',
        kind: 'MULTIPLE_CHOICE',
        selectedOptionIds: [],
      },
    ])
  })

  it('should_submit_text_answers_in_a_topic_exercise', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(textResult)

    renderPlayer('topic-1')
    const answer = await screen.findByRole('textbox', {
      name: 'Text answer for question 1',
    })
    fireEvent.change(answer, { target: { value: '  Answer 😀 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      {
        questionId: 'question-1',
        kind: 'TEXT',
        text: '  Answer 😀 ',
      },
    ])

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await screen.findByText('1 / 1 points')).toBeInTheDocument()
    expect(
      screen.getByText(/Your answer: Answer 😀 · Correct/u)
    ).toBeInTheDocument()
    expect(screen.getByText('Correct answers: answer 😀')).toBeInTheDocument()
  })

  it('should_submit_mixed_gap_answers_in_a_topic_exercise', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: gapsContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(gapsResult)

    renderPlayer('topic-1')
    fireEvent.change(
      await screen.findByRole('textbox', {
        name: 'Answer for gap 1 in question 1',
      }),
      { target: { value: 'worked' } }
    )
    expect(screen.getByText('6/500')).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Answer for gap 2 in question 1',
      })
    )
    fireEvent.click(await screen.findByRole('option', { name: 'work' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    const submittedGaps = [
      {
        questionId: 'question-1',
        kind: 'GAPS',
        gaps: [
          { gapId: 'gap-text', mode: 'TEXT', text: 'worked' },
          {
            gapId: 'gap-select',
            mode: 'SELECT',
            selectedOptionId: 'option-1',
          },
        ],
      },
    ]
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
      'opening-1',
      submittedGaps
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await screen.findByText('2 / 2 points')).toBeInTheDocument()
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(screen.getByText('Gap 1: worked · Correct')).toBeInTheDocument()
  })

  it('should_submit_partial_matching_pairs_and_render_results_in_a_topic_exercise', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: matchingContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(matchingResult)

    renderPlayer('topic-1')
    expect(await screen.findByText(/Match each item/u)).toBeInTheDocument()
    expect(screen.queryByText('Correct match:')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('combobox', { name: 'Match for One' }))
    fireEvent.click(await screen.findByRole('option', { name: 'First' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear match for One' }))
    expect(screen.getByText('0 of 2 matches selected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('combobox', { name: 'Match for One' }))
    fireEvent.click(await screen.findByRole('option', { name: 'First' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Match for Two' }))
    expect(
      await screen.findByRole('option', { name: 'First' })
    ).toHaveAttribute('aria-disabled', 'true')
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    expect(
      screen.getByRole('combobox', { name: 'Match for One' })
    ).toBeDisabled()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      {
        questionId: 'question-1',
        kind: 'MATCHING',
        pairs: [{ leftId: 'left-1', rightId: 'right-1' }],
      },
    ])

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await screen.findByText('1 / 2 points')).toBeInTheDocument()
    expect(screen.getByText('One → First · Correct')).toBeInTheDocument()
    expect(screen.getByText('Two → No match · Incorrect')).toBeInTheDocument()
    expect(screen.getByText('Correct match: Second')).toBeInTheDocument()
  })

  it('should_reject_overlong_text_gap_answers_before_requesting_a_ticket', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: gapsContent,
    })

    renderPlayer('topic-1')
    fireEvent.change(
      await screen.findByRole('textbox', {
        name: 'Answer for gap 1 in question 1',
      }),
      { target: { value: '😀'.repeat(501) } }
    )
    expect(
      screen.getByText('501/500 · Maximum length exceeded')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText(
        'Answer for gap 1 in question 1 must be 500 characters or fewer.'
      )
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
    expect(mocks.submitTest).not.toHaveBeenCalled()
  })

  it('should_reject_text_answers_over_the_grapheme_limit_before_requesting_a_ticket', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })

    renderPlayer('topic-1')
    fireEvent.change(
      await screen.findByRole('textbox', {
        name: 'Text answer for question 1',
      }),
      { target: { value: '😀'.repeat(501) } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText('Text answers must be 500 characters or fewer.')
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
    expect(mocks.submitTest).not.toHaveBeenCalled()
  })

  it('should_reject_unpersistable_text_answers_before_requesting_a_ticket', async () => {
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })

    renderPlayer('topic-1')
    fireEvent.change(
      await screen.findByRole('textbox', {
        name: 'Text answer for question 1',
      }),
      { target: { value: '\u0000' } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText(/A text answer contains unsupported characters/u)
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
    expect(mocks.submitTest).not.toHaveBeenCalled()
  })

  it('should_replay_a_pending_submission_after_the_opening_expires', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const now = Date.now()
    const openingExpiry = new Date(now + 60_000).toISOString()
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt: openingExpiry,
      content: playerContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(submittedResult)

    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('Connection lost')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000)
    })

    expect(
      screen.getByText(/This opening expired\. Retry the same submission/u)
    ).toBeInTheDocument()
    const retry = screen.getByRole('button', { name: 'Retry same submission' })
    expect(retry).toBeEnabled()
    fireEvent.click(retry)

    expect(await screen.findByText('1 / 1 points')).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest).toHaveBeenCalledTimes(2)
  })

  it('should_preserve_line_breaks_in_choice_labels', async () => {
    renderPlayer()
    const answer = await screen.findByText('A. First')
    expect(answer).toHaveClass('whitespace-pre-wrap')
  })

  it('should_show_the_player_skeleton_until_the_authorized_opening_is_loaded', async () => {
    let complete: ((opening: OpenedTest) => void) | undefined
    mocks.openTest.mockReset().mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve
        })
    )
    renderPlayer()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading learning test'
    )
    expect(
      screen.queryByRole('button', { name: 'Submit test' })
    ).not.toBeInTheDocument()
    await waitFor(() => expect(mocks.openTest).toHaveBeenCalledTimes(1))
    await act(async () => {
      complete?.({
        openingId: 'opening-1',
        openingCapability: 'guest-secret',
        expiresAt,
        content: playerContent,
      })
    })
    expect(
      await screen.findByRole('button', { name: 'Submit test' })
    ).toBeEnabled()
  })

  it('should_issue_a_new_opening_ticket_after_the_previous_ticket_expires', async () => {
    mocks.openTest
      .mockReset()
      .mockRejectedValueOnce(
        new LearningApiError(
          'Learning operation ticket is invalid or expired',
          'UNAUTHORIZED'
        )
      )
      .mockResolvedValueOnce({
        openingId: 'opening-1',
        openingCapability: 'guest-opening-capability',
        expiresAt,
        content: playerContent,
      })
    mocks.issueOpeningTicket
      .mockReset()
      .mockResolvedValueOnce({ ticket: 'expired-ticket' })
      .mockResolvedValueOnce({ ticket: 'fresh-ticket' })

    renderPlayer()
    fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }))

    expect(await screen.findByLabelText('A. First')).toBeInTheDocument()
    expect(mocks.issueOpeningTicket).toHaveBeenCalledTimes(2)
    expect(mocks.openTest).toHaveBeenNthCalledWith(2, 'test-1', 'fresh-ticket')
  })

  it('should_clear_an_expired_uncommitted_submission_before_allowing_a_new_ticket', async () => {
    mocks.issueSubmissionTicket
      .mockReset()
      .mockResolvedValueOnce({ ticket: 'expired-ticket' })
      .mockResolvedValueOnce({ ticket: 'fresh-ticket' })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(
        new LearningApiError(
          'Learning operation ticket is invalid or expired',
          'UNAUTHORIZED'
        )
      )
      .mockResolvedValueOnce(submittedResult)

    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('Learning operation ticket is invalid or expired')

    expect(
      screen.queryByRole('button', { name: 'Retry same submission' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(await screen.findByText('1 / 1 points')).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(2)
    expect(mocks.submitTest.mock.calls[1]?.[1]).toBe('fresh-ticket')
  })

  it('should_stop_retrying_a_submission_after_its_receipt_expires', async () => {
    const receiptError = new LearningApiError(
      'Learning operation receipt has expired',
      'UNAUTHORIZED'
    )
    expect(isLearningOperationTerminal(receiptError)).toBe(true)
    expect(isLearningReceiptExpired(receiptError)).toBe(true)
    mocks.issueSubmissionTicket.mockResolvedValue({
      ticket: 'submission-ticket',
    })
    mocks.submitTest.mockReset().mockRejectedValue(receiptError)

    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText(/The result recovery window expired/u)
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Submit test' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Retry same submission' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Open a new attempt' })
    ).toBeInTheDocument()
  })

  it('should_hide_protected_questions_and_notify_when_ticket_issuance_revokes_access', async () => {
    mocks.issueSubmissionTicket.mockRejectedValue(
      new LearningApiError('Test access revoked', 'FORBIDDEN')
    )
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText('Test access unavailable')
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('A. First')).not.toBeInTheDocument()
    expect(mocks.submitTest).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Test access revoked')
  })

  it('should_remove_the_retry_action_when_access_is_revoked_after_submit', async () => {
    mocks.submitTest.mockReset()
    mocks.issueSubmissionTicket.mockResolvedValue({
      ticket: 'submission-ticket',
    })
    mocks.submitTest.mockRejectedValue(
      new LearningApiError('Test is not available for opening', 'FORBIDDEN')
    )
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText('Test access unavailable')
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('A. First')).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Your answers are ready to submit/u)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Retry same submission' })
    ).not.toBeInTheDocument()
  })

  it('should_explain_that_submission_is_waiting_while_the_browser_is_offline', async () => {
    mocks.submitTest.mockReset().mockResolvedValue(submittedResult)
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    act(() => onlineManager.setOnline(false))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByRole('button', { name: 'Waiting for connection…' })
    ).toBeDisabled()
    expect(
      screen.getByText(
        'The submission will continue when the connection returns.'
      )
    ).toBeInTheDocument()
    expect(mocks.submitTest).not.toHaveBeenCalled()

    act(() => onlineManager.setOnline(true))
    await screen.findByText('1 / 1 points')
    expect(mocks.submitTest).toHaveBeenCalledTimes(1)
  })

  it('should_confirm_clearing_answers_without_opening_a_new_attempt', async () => {
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Clear answers' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Clear your answers and keep this test opening?'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(screen.getByLabelText('A. First')).not.toBeChecked()
    )
    expect(mocks.issueOpeningTicket).toHaveBeenCalledTimes(1)
    expect(mocks.openTest).toHaveBeenCalledTimes(1)
  })

  it('should_lock_answers_and_prevent_duplicate_submits_while_the_ticket_is_being_issued', async () => {
    let issueTicket: ((value: { ticket: string }) => void) | undefined
    mocks.issueSubmissionTicket.mockImplementation(
      () =>
        new Promise((resolve) => {
          issueTicket = resolve
        })
    )
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    const submit = screen.getByRole('button', { name: 'Submit test' })
    fireEvent.click(submit)
    fireEvent.click(submit)

    expect(submit).toBeDisabled()
    expect(screen.getByLabelText('A. First')).toBeDisabled()
    await waitFor(() =>
      expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    )
    await act(async () => {
      issueTicket?.({ ticket: 'single-ticket' })
    })
    await screen.findByRole('alert')
    expect(mocks.submitTest).toHaveBeenCalledTimes(1)
  })

  it('should_create_a_new_opening_without_old_answers_when_the_test_route_changes', async () => {
    const { client, rerender } = renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))

    rerender(
      <NuqsTestingAdapter hasMemory>
        <QueryClientProvider client={client}>
          <LearningPlayer testId='test-2' />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    )

    await waitFor(() =>
      expect(mocks.issueOpeningTicket).toHaveBeenCalledWith('test-2')
    )
    expect(await screen.findByLabelText('A. First')).not.toBeChecked()
  })

  it('should_not_duplicate_the_opening_in_strict_mode', async () => {
    const client = new QueryClient()
    render(
      <StrictMode>
        <NuqsTestingAdapter hasMemory>
          <QueryClientProvider client={client}>
            <LearningPlayer testId='test-1' />
          </QueryClientProvider>
        </NuqsTestingAdapter>
      </StrictMode>
    )

    await screen.findByLabelText('A. First')

    expect(mocks.issueOpeningTicket).toHaveBeenCalledTimes(1)
    expect(mocks.openTest).toHaveBeenCalledTimes(1)
  })

  it('should_start_a_new_principal_without_transferring_guest_answers_after_sign_in', async () => {
    const { client, rerender } = renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    mocks.authState = {
      status: 'authenticated',
      user: {
        id: 'learner-1',
        firstName: 'Learner',
        email: 'learner@example.test',
      },
    }

    rerender(
      <NuqsTestingAdapter hasMemory>
        <QueryClientProvider client={client}>
          <LearningPlayer testId='test-1' />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    )

    await waitFor(() =>
      expect(mocks.issueOpeningTicket).toHaveBeenCalledTimes(2)
    )
    expect(await screen.findByLabelText('A. First')).not.toBeChecked()
  })

  it('should_confirm_in_app_navigation_before_discarding_guest_answers', async () => {
    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'They will not be transferred when you sign in.'
    )
    expect(mocks.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByLabelText('A. First')).toBeChecked()
  })

  it('should_remove_guest_submission_and_result_data_from_the_mutation_cache_after_leaving', async () => {
    mocks.submitTest.mockReset().mockResolvedValue(submittedResult)
    const { client, unmount } = renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('1 / 1 points')

    unmount()

    await waitFor(() =>
      expect(client.getMutationCache().getAll()).toHaveLength(0)
    )
  })

  it('should_keep_the_topic_context_when_an_authenticated_learner_submits', async () => {
    mocks.authState = {
      status: 'authenticated',
      user: {
        id: 'learner-1',
        firstName: 'Learner',
        email: 'learner@example.test',
      },
    }
    mocks.submitTest.mockReset().mockResolvedValue({
      ...submittedResult,
      resultCapability: null,
    })

    renderPlayer('topic-1')
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/learning/results/attempt-1?testId=test-1&topicId=topic-1'
      )
    )
  })
})
