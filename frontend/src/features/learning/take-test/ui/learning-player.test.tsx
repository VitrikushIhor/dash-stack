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
import {
  GAP_MODE,
  INLINE_MARK,
  type LearningAnswer,
  LearningApiError,
  type LearningPlayerContent,
  type LearningResult,
  type LearningSourceAttributionData,
  QUESTION_KIND,
  documentFromText,
  isLearningOpeningExpired,
  isLearningOperationTerminal,
  isLearningReceiptExpired,
  textFromDocument,
} from '@/entities/learning'
import type { AuthState } from '@/entities/user'
import { LearningPlayer } from './learning-player'

type MultipleChoicePlayerQuestion = Extract<
  LearningPlayerContent['groups'][number]['questions'][number],
  { kind: 'MULTIPLE_CHOICE' }
>

type OpenedTest = {
  openingId: string
  openingCapability: string | null
  expiresAt: string
  content: LearningPlayerContent
  sourceAttribution: LearningSourceAttributionData
}

const defaultSourceAttribution: LearningSourceAttributionData = {
  displayName: 'Learning author',
  avatarKey: null,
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

function findScoreHeading(score: string) {
  return screen.findByRole('heading', { name: score, level: 2 })
}

function getScoreHeading(score: string) {
  return screen.getByRole('heading', { name: score, level: 2 })
}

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
vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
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
              label: documentFromText('First'),
            },
            {
              optionId: 'option-2',
              label: documentFromText('Second'),
            },
          ],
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

function createMultipleChoiceContent(): LearningPlayerContent {
  const group = playerContent.groups[0]
  const sourceQuestion = group?.questions[0]
  if (!group || sourceQuestion?.kind !== 'SINGLE_CHOICE')
    throw new Error('Expected a single-choice fixture question')
  const question: MultipleChoicePlayerQuestion = {
    questionId: 'question-multiple',
    kind: 'MULTIPLE_CHOICE',
    prompt: sourceQuestion.prompt,
    options: sourceQuestion.options,
  }
  return {
    ...playerContent,
    groups: [{ ...group, questions: [question] }],
  }
}

function createMultipleChoiceResult(
  content: LearningPlayerContent,
  selectedOptionIds: string[],
  isCorrect: boolean
): LearningResult {
  return {
    ...submittedResult,
    content,
    score: {
      earnedPoints: isCorrect ? 1 : 0,
      maxPoints: 1,
      percentage: isCorrect ? 100 : 0,
    },
    questions: [
      {
        questionId: 'question-multiple',
        kind: 'MULTIPLE_CHOICE',
        selectedOptionIds,
        correctOptionIds: ['option-1', 'option-2'],
        isCorrect,
        earnedPoints: isCorrect ? 1 : 0,
        maxPoints: 1,
        explanation: null,
      },
    ],
  }
}

function createMatchingContent(): LearningPlayerContent {
  const group = playerContent.groups[0]
  const sourceQuestion = group?.questions[0]
  if (!group || sourceQuestion?.kind !== 'SINGLE_CHOICE')
    throw new Error('Expected a single-choice fixture question')
  return {
    ...playerContent,
    groups: [
      {
        ...group,
        questions: [
          {
            questionId: 'question-matching',
            kind: 'MATCHING',
            prompt: sourceQuestion.prompt,
            configuration: {
              left: [
                {
                  elementId: 'left-cat',
                  label: sourceQuestion.options[0]!.label,
                },
                {
                  elementId: 'left-dog',
                  label: sourceQuestion.options[1]!.label,
                },
              ],
              right: [
                {
                  elementId: 'right-cat',
                  label: sourceQuestion.options[0]!.label,
                },
                {
                  elementId: 'right-dog',
                  label: sourceQuestion.options[1]!.label,
                },
              ],
            },
          },
        ],
      },
    ],
  }
}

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
      sourceAttribution: defaultSourceAttribution,
    })
    mocks.openExercise.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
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

  it('should_render_the_source_author_name', async () => {
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: playerContent,
      sourceAttribution: {
        displayName: 'Ada Author',
        avatarKey: 'avatars/ada.webp',
      },
    })

    renderPlayer()

    expect(await screen.findByText('Ada Author')).toBeInTheDocument()
    expect(screen.getByText('Created by')).toBeInTheDocument()
  })

  it('should_show_the_opening_validity_note_and_place_submit_after_the_questions', async () => {
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: playerContent,
      sourceAttribution: { displayName: 'Ada Author', avatarKey: null },
    })

    renderPlayer()

    expect(
      await screen.findByText('This opening is valid for 24 hours')
    ).toBeInTheDocument()
    const submit = screen.getByRole('button', { name: 'Submit test' })
    const firstQuestion = screen.getAllByRole('group')[0]
    expect(
      firstQuestion.compareDocumentPosition(submit) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('should_show_deleted_user_without_an_avatar', async () => {
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: playerContent,
      sourceAttribution: { displayName: 'Deleted user', avatarKey: null },
    })

    const { container } = renderPlayer()

    expect(await screen.findByText('Deleted user')).toBeInTheDocument()
    expect(container.querySelector('img')).not.toBeInTheDocument()
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
  })

  it('should_render_formatted_choice_option_labels', async () => {
    const markedContent: LearningPlayerContent = {
      ...playerContent,
      groups: playerContent.groups.map((group) => ({
        ...group,
        questions: group.questions.map((question) =>
          question.kind === QUESTION_KIND.SINGLE_CHOICE
            ? {
                ...question,
                options: question.options.map((option, index) =>
                  index === 0
                    ? {
                        ...option,
                        label: {
                          ...option.label,
                          content: [
                            {
                              type: 'paragraph',
                              content: [
                                {
                                  type: 'text',
                                  text: 'First',
                                  marks: [{ type: INLINE_MARK.BOLD }],
                                },
                              ],
                            },
                          ],
                        },
                      }
                    : option
                ),
              }
            : question
        ),
      })),
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: markedContent,
    })

    const view = renderPlayer()

    const option = await screen.findByLabelText('A. First')
    expect(view.container.querySelector('strong')).toHaveTextContent('First')
    expect(option).toBeInTheDocument()
  })

  it('should_render_formatted_select_gap_options', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    const markedLabel = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'text' as const,
              text: 'Choice',
              marks: [{ type: INLINE_MARK.ITALIC }],
            },
          ],
        },
      ],
    }
    const content: LearningPlayerContent = {
      ...playerContent,
      groups: [
        {
          ...playerContent.groups[0]!,
          questions: [
            {
              questionId: 'gap-question',
              kind: QUESTION_KIND.GAPS,
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'gap', gapId: 'gap-1' }],
                  },
                ],
              },
              configuration: {
                gaps: [
                  {
                    gapId: 'gap-1',
                    mode: GAP_MODE.SELECT,
                    options: [{ optionId: 'option-1', label: markedLabel }],
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content,
    })
    renderPlayer()

    fireEvent.click(
      await screen.findByRole('combobox', {
        name: 'Answer for gap 1 in question 1',
      })
    )
    const option = await screen.findByRole('option', { name: 'Choice' })
    expect(option.querySelector('em')).toHaveTextContent('Choice')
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
      expect(getScoreHeading('1 / 1 points')).toBeInTheDocument()
    )
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(screen.getByText('Correct answer: First')).toBeInTheDocument()
  })

  it('should_submit_multiple_choice_as_an_exact_selection_set_and_show_the_key_after_submission', async () => {
    const multipleContent = createMultipleChoiceContent()
    const result = createMultipleChoiceResult(
      multipleContent,
      ['option-1', 'option-2'],
      true
    )
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: multipleContent,
      sourceAttribution: defaultSourceAttribution,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(result)
    renderPlayer()
    expect(await screen.findByText(/Choose one/u)).toBeInTheDocument()
    expect(screen.queryByText(/Correct answers:/u)).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('A. First'))
    fireEvent.click(screen.getByLabelText('B. Second'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('Connection lost')
    const answers: LearningAnswer[] = [
      {
        questionId: 'question-multiple',
        kind: 'MULTIPLE_CHOICE',
        selectedOptionIds: ['option-1', 'option-2'],
      },
    ]
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
      'opening-1',
      answers
    )
    expect(mocks.submitTest).toHaveBeenNthCalledWith(
      1,
      'opening-1',
      'submission-ticket',
      answers,
      'guest-opening-capability'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await findScoreHeading('1 / 1 points')).toBeInTheDocument()
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(
      screen.getByText('Correct answers: First · Second')
    ).toBeInTheDocument()
  })

  it.each([
    { selection: 'unanswered', selectedIds: [] },
    { selection: 'partial', selectedIds: ['option-1'] },
  ])(
    'should_submit_a_$selection_multiple_choice_response_and_show_it_as_incorrect',
    async ({ selectedIds }) => {
      const content = createMultipleChoiceContent()
      const result = createMultipleChoiceResult(content, selectedIds, false)
      mocks.openTest.mockResolvedValue({
        openingId: 'opening-1',
        sourceAttribution: defaultSourceAttribution,
        openingCapability: 'guest-opening-capability',
        expiresAt,
        content,
      })
      mocks.submitTest
        .mockReset()
        .mockRejectedValueOnce(new Error('Connection lost'))
        .mockResolvedValueOnce(result)
      renderPlayer()
      await screen.findByText(/Choose one/u)
      if (selectedIds.includes('option-1'))
        fireEvent.click(screen.getByLabelText('A. First'))
      fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

      await screen.findByText('Connection lost')
      expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
        {
          questionId: 'question-multiple',
          kind: 'MULTIPLE_CHOICE',
          selectedOptionIds: selectedIds,
        },
      ])
      fireEvent.click(
        screen.getByRole('button', { name: 'Retry same submission' })
      )
      expect(await findScoreHeading('0 / 1 points')).toBeInTheDocument()
      expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
      expect(mocks.submitTest.mock.calls[1]).toEqual(
        mocks.submitTest.mock.calls[0]
      )
      expect(screen.getByText(/Your answers:/u)).toBeInTheDocument()
      expect(
        screen.getByText('Correct answers: First · Second')
      ).toBeInTheDocument()
    }
  )

  it('should_submit_text_answers_without_exposing_the_solution_before_submission', async () => {
    const textContent: LearningPlayerContent = {
      ...playerContent,
      groups: [
        {
          ...playerContent.groups[0]!,
          questions: [
            ...playerContent.groups[0]!.questions,
            {
              questionId: 'question-text',
              kind: 'TEXT',
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Type the answer' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce({
        ...submittedResult,
        content: textContent,
        score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
        questions: [
          submittedResult.questions[0]!,
          {
            questionId: 'question-text',
            kind: 'TEXT',
            text: 'north\nsouth',
            acceptedAnswers: ['north\nsouth'],
            isCorrect: true,
            earnedPoints: 1,
            maxPoints: 1,
            explanation: null,
          },
        ],
      })
    renderPlayer()
    const textAnswer = await screen.findByRole('textbox', {
      name: 'Text answer for question 2',
    })
    fireEvent.change(textAnswer, { target: { value: 'north\nsouth' } })
    expect(textAnswer).toHaveValue('north\nsouth')
    expect(
      screen.queryByText('answer', { exact: true })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    const submittedAnswers: LearningAnswer[] = [
      {
        questionId: 'question-1',
        kind: 'SINGLE_CHOICE',
        selectedOptionId: 'option-1',
      },
      { questionId: 'question-text', kind: 'TEXT', text: 'north\nsouth' },
    ]
    await screen.findByText('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
      'opening-1',
      submittedAnswers
    )
    expect(mocks.submitTest).toHaveBeenNthCalledWith(
      1,
      'opening-1',
      'submission-ticket',
      submittedAnswers,
      'guest-opening-capability'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await findScoreHeading('2 / 2 points')).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(
      screen.getByText(
        (_, element) => element?.textContent === 'Correct answers: north\nsouth'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Your answer: north\s+south · Correct/u)
    ).toBeInTheDocument()
    expect(textAnswer).toHaveValue('north\nsouth')
  })

  it('should_submit_matching_pairs_in_left_author_order_and_show_correct_matches', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    const content = createMatchingContent()
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content,
    })
    const matchingResult: LearningResult = {
      ...submittedResult,
      content,
      score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
      questions: [
        {
          questionId: 'question-matching',
          kind: 'MATCHING',
          pairs: [
            {
              leftId: 'left-cat',
              selectedRightId: 'right-dog',
              correctRightId: 'right-cat',
              isCorrect: false,
              earnedPoints: 0,
              maxPoints: 1,
            },
            {
              leftId: 'left-dog',
              selectedRightId: 'right-cat',
              correctRightId: 'right-dog',
              isCorrect: true,
              earnedPoints: 1,
              maxPoints: 1,
            },
          ],
          earnedPoints: 1,
          maxPoints: 2,
          explanation: null,
        },
      ],
    }
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(matchingResult)
    renderPlayer()
    expect(await screen.findByText(/Choose one/u)).toBeInTheDocument()

    const servedQuestion = content.groups[0]!.questions[0]!
    const expectedChoiceOrder = (
      servedQuestion.kind === 'MATCHING'
        ? servedQuestion.configuration.right
        : []
    ).map((element) => textFromDocument(element.label))
    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 1',
      })
    )
    const initialChoiceOrder = screen
      .getAllByRole('option')
      .filter((option) => option.textContent !== 'Unanswered')
      .map((option) => option.textContent)
    expect(initialChoiceOrder).toEqual(expectedChoiceOrder)
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    })

    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 1',
      })
    )
    fireEvent.click(await screen.findByRole('option', { name: 'Second' }))
    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 1',
      })
    )
    expect(
      screen
        .getAllByRole('option')
        .filter((option) => option.textContent !== 'Unanswered')
        .map((option) => option.textContent)
    ).toEqual(initialChoiceOrder)
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    })
    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Match for left item 2 in question 1',
      })
    )
    expect(
      await screen.findByRole('option', { name: 'Second' })
    ).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(await screen.findByRole('option', { name: 'First' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    await screen.findByText('Connection lost')
    const answers: LearningAnswer[] = [
      {
        questionId: 'question-matching',
        kind: 'MATCHING',
        pairs: [
          { leftId: 'left-cat', rightId: 'right-dog' },
          { leftId: 'left-dog', rightId: 'right-cat' },
        ],
      },
    ]
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
      'opening-1',
      answers
    )
    expect(mocks.submitTest).toHaveBeenNthCalledWith(
      1,
      'opening-1',
      'submission-ticket',
      answers,
      'guest-opening-capability'
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await findScoreHeading('1 / 2 points')).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(screen.getByText('First → Second · Incorrect')).toBeInTheDocument()
    expect(screen.getByText('Second → First · Correct')).toBeInTheDocument()
    expect(screen.getByText('Correct match: First')).toBeInTheDocument()
    expect(screen.getByText('Correct match: Second')).toBeInTheDocument()
  })

  it('should_render_gaps_and_matching_questions_in_the_same_player', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    const matchingContent = createMatchingContent()
    const group = matchingContent.groups[0]
    const matchingQuestion = group?.questions[0]
    if (!group || matchingQuestion?.kind !== 'MATCHING')
      throw new Error('Expected a matching player question')
    const content: LearningPlayerContent = {
      ...matchingContent,
      groups: [
        {
          ...group,
          questions: [
            {
              questionId: 'question-gap',
              kind: 'GAPS',
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', text: 'I ' },
                      { type: 'gap', gapId: 'gap-1' },
                      { type: 'text', text: ' can.' },
                    ],
                  },
                ],
              },
              configuration: {
                gaps: [{ gapId: 'gap-1', mode: 'TEXT' }],
              },
            },
            matchingQuestion,
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content,
    })

    renderPlayer()

    expect(
      await screen.findByRole('textbox', {
        name: 'Answer for gap 1 in question 1',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 2',
      })
    ).toBeInTheDocument()
  })

  it('should_allow_a_right_element_that_matches_the_preferred_placeholder', async () => {
    const source = createMatchingContent()
    const question = source.groups[0]?.questions[0]
    if (question?.kind !== 'MATCHING')
      throw new Error('Expected a matching player question')
    const rightElement = question.configuration.right[0]
    if (!rightElement) throw new Error('Expected a right matching element')
    const content: LearningPlayerContent = {
      ...source,
      groups: [
        {
          ...source.groups[0]!,
          questions: [
            {
              ...question,
              configuration: {
                ...question.configuration,
                right: [
                  { ...rightElement, elementId: '__unanswered__' },
                  question.configuration.right[1]!,
                ],
              },
            },
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content,
    })
    renderPlayer()
    expect(await screen.findByText(/Choose one/u)).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 1',
      })
    )
    fireEvent.click(screen.getByRole('option', { name: 'First' }))

    expect(
      screen.getByRole('combobox', {
        name: 'Match for left item 1 in question 1',
      })
    ).toHaveTextContent('First')
  })

  it('should_submit_skipped_text_with_an_empty_string_and_keep_ticket_retry_identical', async () => {
    const textContent: LearningPlayerContent = {
      ...playerContent,
      groups: [
        {
          ...playerContent.groups[0]!,
          questions: [
            {
              questionId: 'constructor',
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
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })
    const skippedResult: LearningResult = {
      ...submittedResult,
      content: textContent,
      score: { earnedPoints: 0, maxPoints: 1, percentage: 0 },
      questions: [
        {
          questionId: 'constructor',
          kind: 'TEXT',
          text: null,
          acceptedAnswers: ['answer'],
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    mocks.submitTest
      .mockReset()
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce(skippedResult)
    renderPlayer()
    const textAnswer = await screen.findByRole('textbox', {
      name: 'Text answer for question 1',
    })
    expect(textAnswer).toHaveValue('')
    fireEvent.change(textAnswer, { target: { value: 'temporary' } })
    expect(
      screen.getByRole('button', { name: 'Clear answers' })
    ).toBeInTheDocument()
    fireEvent.change(textAnswer, { target: { value: '' } })
    expect(
      screen.queryByRole('button', { name: 'Clear answers' })
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('Connection lost')
    const submittedAnswers: LearningAnswer[] = [
      { questionId: 'constructor', kind: 'TEXT', text: '' },
    ]
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith(
      'opening-1',
      submittedAnswers
    )
    expect(mocks.submitTest).toHaveBeenNthCalledWith(
      1,
      'opening-1',
      'submission-ticket',
      submittedAnswers,
      'guest-opening-capability'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Retry same submission' })
    )
    expect(await findScoreHeading('0 / 1 points')).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledTimes(1)
    expect(mocks.submitTest.mock.calls[1]).toEqual(
      mocks.submitTest.mock.calls[0]
    )
    expect(
      screen.getByText(/Your answer: No answer · Incorrect/u)
    ).toBeInTheDocument()
  })

  it('should_explain_answer_limits_and_reject_invalid_text_before_issuing_a_ticket', async () => {
    const textContent: LearningPlayerContent = {
      ...playerContent,
      groups: [
        {
          ...playerContent.groups[0]!,
          questions: [
            {
              questionId: 'text-question',
              kind: 'TEXT',
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [{ type: 'paragraph', content: [] }],
              },
            },
          ],
        },
      ],
    }
    mocks.openTest.mockResolvedValue({
      openingId: 'opening-1',
      sourceAttribution: defaultSourceAttribution,
      openingCapability: 'guest-opening-capability',
      expiresAt,
      content: textContent,
    })
    mocks.submitTest.mockReset().mockRejectedValue(new Error('Connection lost'))
    renderPlayer()
    const answer = await screen.findByRole('textbox', {
      name: 'Text answer for question 1',
    })
    fireEvent.change(answer, { target: { value: '😀'.repeat(501) } })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Maximum length exceeded'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    expect(
      await screen.findByText(
        'Text answer for question 1 must be 500 characters or fewer.'
      )
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
    fireEvent.change(answer, { target: { value: '\u0000' } })
    expect(
      screen.getByText('Remove unsupported NUL or invalid Unicode characters.')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    expect(
      await screen.findByText(/contains unsupported characters/u)
    ).toBeInTheDocument()
    expect(mocks.issueSubmissionTicket).not.toHaveBeenCalled()
    fireEvent.change(answer, { target: { value: 'valid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))
    await screen.findByText('Connection lost')
    expect(mocks.issueSubmissionTicket).toHaveBeenCalledWith('opening-1', [
      { questionId: 'text-question', kind: 'TEXT', text: 'valid' },
    ])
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
      sourceAttribution: defaultSourceAttribution,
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

    expect(await findScoreHeading('1 / 1 points')).toBeInTheDocument()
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
        sourceAttribution: defaultSourceAttribution,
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
        sourceAttribution: defaultSourceAttribution,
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

    expect(await findScoreHeading('1 / 1 points')).toBeInTheDocument()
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

  it('should_offer_a_new_attempt_and_block_submitting_when_the_server_reports_the_opening_expired', async () => {
    const openingError = new LearningApiError(
      'Learning test opening has expired',
      'UNAUTHORIZED'
    )
    expect(isLearningOpeningExpired(openingError)).toBe(true)
    mocks.issueSubmissionTicket.mockResolvedValue({
      ticket: 'submission-ticket',
    })
    mocks.submitTest.mockReset().mockRejectedValue(openingError)

    renderPlayer()
    fireEvent.click(await screen.findByLabelText('A. First'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit test' }))

    expect(
      await screen.findByText(/This opening expired after 24 hours/u)
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Open a new attempt' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit test' })).toBeDisabled()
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
    await findScoreHeading('1 / 1 points')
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
    await findScoreHeading('1 / 1 points')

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
