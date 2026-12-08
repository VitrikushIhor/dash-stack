import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LearningApiError, learningApi } from '../api/learning-api'
import { LearningEditor } from './learning-editor'

const mocks = vi.hoisted(() => ({ push: vi.fn<(path: string) => void>() }))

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
    authState: { status: 'authenticated', user: { id: 'author-1' } },
    refetch: vi.fn(),
  }),
}))

const draftContent = {
  schemaVersion: 1 as const,
  title: 'Initial title',
  description: '',
  groups: [],
}

const choiceDocument = (text: string) => ({
  schemaVersion: 1 as const,
  type: 'doc' as const,
  content: text
    ? [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text }],
        },
      ]
    : [],
})

function renderEditor() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  const view = render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={client}>
        <LearningEditor testId='test-1' />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
  return { ...view, client }
}

describe('LearningEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(learningApi, 'getDraft')
      .mockResolvedValueOnce({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: draftContent,
      })
      .mockResolvedValueOnce({
        testId: 'test-1',
        revision: 5,
        accessRevision: 2,
        content: { ...draftContent, title: 'Updated by another editor' },
      })
    vi.spyOn(learningApi, 'saveDraft').mockRejectedValue(
      new LearningApiError(
        'Draft revision changed; reload before saving',
        'CONFLICT'
      )
    )
  })

  it('should_save_a_matching_question_using_the_backend_draft_contract', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'matching-1',
                  kind: 'MATCHING',
                  prompt: choiceDocument('Match these.'),
                  configuration: { left: [], right: [] },
                  solution: { pairs: [] },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })
    vi.mocked(learningApi.saveDraft).mockResolvedValue({
      testId: 'test-1',
      revision: 5,
    })

    renderEditor()

    expect(await screen.findAllByText('Matching pairs')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Add left item' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add right item' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Left item 1' }), {
      target: { value: 'one' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Right item 1' }), {
      target: { value: 'uno' },
    })
    const rightItemId = screen
      .getByRole('option', { name: 'Right item 1: uno' })
      .getAttribute('value')
    if (!rightItemId) throw new Error('Expected a generated right item ID')
    fireEvent.change(
      screen.getByRole('combobox', { name: 'Match left item 1' }),
      { target: { value: rightItemId } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(learningApi.saveDraft).toHaveBeenCalled())
    const savedDraft = vi.mocked(learningApi.saveDraft).mock.calls[0]?.[2]
    const savedQuestion = savedDraft?.groups[0]?.questions[0]
    if (savedQuestion?.kind !== 'MATCHING')
      throw new Error('Expected the saved question to be MATCHING')
    expect(savedQuestion.configuration.left).toEqual([
      expect.objectContaining({ label: choiceDocument('one') }),
    ])
    expect(savedQuestion.configuration.right).toEqual([
      expect.objectContaining({ label: choiceDocument('uno') }),
    ])
    expect(savedQuestion.solution.pairs).toEqual([
      {
        leftId: savedQuestion.configuration.left[0]?.elementId,
        rightId: rightItemId,
      },
    ])
  })

  it('should_confirm_list_formatting_loss_when_changing_gap_prompt_to_matching', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'gaps-1',
                  kind: 'GAPS',
                  prompt: {
                    schemaVersion: 1,
                    type: 'doc',
                    content: [
                      {
                        type: 'orderedList',
                        content: [
                          {
                            type: 'listItem',
                            content: [
                              {
                                type: 'paragraph',
                                content: [
                                  { type: 'text', text: 'List context' },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  configuration: { gaps: [] },
                  solution: { gaps: [] },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })

    renderEditor()
    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Question 1 type' }),
      { target: { value: 'MATCHING' } }
    )

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Bullet and ordered list formatting becomes plain paragraphs.'
    )
  })

  it('should_save_a_mixed_gap_question_using_the_backend_draft_contract', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'SINGLE_CHOICE',
                  prompt: choiceDocument(''),
                  options: [
                    { optionId: 'option-1', label: choiceDocument('') },
                    { optionId: 'option-2', label: choiceDocument('') },
                  ],
                  solution: { correctOptionId: null },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })
    vi.mocked(learningApi.saveDraft).mockResolvedValue({
      testId: 'test-1',
      revision: 5,
    })

    renderEditor()
    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Question 1 type' }),
      { target: { value: 'GAPS' } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add text segment' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Prompt text 1.1' }), {
      target: { value: 'I ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add gap' }))
    const firstMode = screen.getByRole('combobox', {
      name: 'Gap 1 answer mode',
    })
    fireEvent.change(firstMode, { target: { value: 'SELECT' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Gap 1 option 1' }), {
      target: { value: 'when' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Gap 1 option 2' }), {
      target: { value: 'until' },
    })
    fireEvent.click(
      screen.getByRole('radio', {
        name: 'Correct option 1 for gap 1',
      })
    )
    fireEvent.change(firstMode, { target: { value: 'TEXT' } })
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Changing this gap to a typed answer will remove its options and selected answer.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(firstMode).toHaveValue('SELECT')
    fireEvent.click(screen.getByRole('button', { name: 'Add gap' }))
    fireEvent.change(
      screen.getByRole('textbox', {
        name: 'Gap 2 accepted answer 1',
      }),
      { target: { value: 'will' } }
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove gap' })[0]!)
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Removing this gap also deletes its options and accepted answers.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move gap 2 up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(learningApi.saveDraft).toHaveBeenCalled())
    const savedDraft = vi.mocked(learningApi.saveDraft).mock.calls[0]?.[2]
    const savedQuestion = savedDraft?.groups[0]?.questions[0]
    if (savedQuestion?.kind !== 'GAPS')
      throw new Error('Expected the saved question to be GAPS')
    const [firstGap, secondGap] = savedQuestion.configuration.gaps
    const [firstSolution, secondSolution] = savedQuestion.solution.gaps
    expect(firstGap).toMatchObject({
      mode: 'TEXT',
    })
    expect(secondGap).toMatchObject({
      mode: 'SELECT',
      options: [
        expect.objectContaining({ label: choiceDocument('when') }),
        expect.objectContaining({ label: choiceDocument('until') }),
      ],
    })
    expect([firstSolution?.gapId, secondSolution?.gapId]).toEqual([
      firstGap?.gapId,
      secondGap?.gapId,
    ])
    expect(firstSolution).toEqual({
      gapId: firstGap?.gapId,
      mode: 'TEXT',
      acceptedAnswers: ['will'],
    })
    expect(secondSolution).toMatchObject({
      gapId: secondGap?.gapId,
      mode: 'SELECT',
      correctOptionId: expect.any(String),
    })
    expect(savedQuestion.prompt.content[0]?.content).toEqual([
      { type: 'text', text: 'I ' },
      { type: 'gap', gapId: firstGap?.gapId },
      { type: 'gap', gapId: secondGap?.gapId },
    ])
  })

  it('should_save_multiple_choice_authoring_with_the_backend_contract', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'SINGLE_CHOICE',
                  prompt: choiceDocument('Choose one'),
                  options: [
                    { optionId: 'option-1', label: choiceDocument('First') },
                    { optionId: 'option-2', label: choiceDocument('Second') },
                  ],
                  solution: { correctOptionId: null },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })
    vi.mocked(learningApi.saveDraft).mockResolvedValue({
      testId: 'test-1',
      revision: 5,
    })

    renderEditor()
    const type = await screen.findByRole('combobox', {
      name: 'Question 1 type',
    })
    fireEvent.change(type, { target: { value: 'MULTIPLE_CHOICE' } })
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Correct answer option 2' })
    )
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Correct answer option 1' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() =>
      expect(learningApi.saveDraft).toHaveBeenCalledWith(
        'test-1',
        4,
        expect.objectContaining({
          groups: [
            expect.objectContaining({
              questions: [
                expect.objectContaining({
                  kind: 'MULTIPLE_CHOICE',
                  configuration: {
                    options: [
                      expect.objectContaining({ optionId: 'option-1' }),
                      expect.objectContaining({ optionId: 'option-2' }),
                    ],
                  },
                  solution: { correctOptionIds: ['option-2', 'option-1'] },
                }),
              ],
            }),
          ],
        })
      )
    )

    fireEvent.change(type, { target: { value: 'SINGLE_CHOICE' } })
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      /The first correct answer in the option list will be kept/
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(type).toHaveValue('MULTIPLE_CHOICE')
    expect(
      screen.getByRole('checkbox', { name: 'Correct answer option 1' })
    ).toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: 'Correct answer option 2' })
    ).toBeChecked()

    fireEvent.change(type, { target: { value: 'SINGLE_CHOICE' } })
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      /The first correct answer in the option list will be kept/
    )
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(
      await screen.findByRole('radio', { name: 'Correct answer option 1' })
    ).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(learningApi.saveDraft).toHaveBeenCalledTimes(2))
    expect(learningApi.saveDraft).toHaveBeenLastCalledWith(
      'test-1',
      5,
      expect.objectContaining({
        groups: [
          expect.objectContaining({
            questions: [
              expect.objectContaining({
                kind: 'SINGLE_CHOICE',
                solution: { correctOptionId: 'option-1' },
              }),
            ],
          }),
        ],
      })
    )
  })

  it('should_save_text_authoring_and_confirm_before_discarding_accepted_answers', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'SINGLE_CHOICE',
                  prompt: choiceDocument('Write a word.'),
                  options: [
                    { optionId: 'option-1', label: choiceDocument('') },
                    { optionId: 'option-2', label: choiceDocument('') },
                  ],
                  solution: { correctOptionId: null },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })
    vi.mocked(learningApi.saveDraft).mockResolvedValue({
      testId: 'test-1',
      revision: 5,
    })

    renderEditor()
    const type = await screen.findByRole('combobox', {
      name: 'Question 1 type',
    })
    fireEvent.change(type, { target: { value: 'TEXT' } })
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Accepted answer 1' }),
      {
        target: { value: "don't" },
      }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add accepted answer' }))
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Accepted answer 2' }),
      {
        target: { value: 'do not' },
      }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() =>
      expect(learningApi.saveDraft).toHaveBeenCalledWith(
        'test-1',
        4,
        expect.objectContaining({
          groups: [
            expect.objectContaining({
              questions: [
                expect.objectContaining({
                  questionId: 'question-1',
                  kind: 'TEXT',
                  configuration: {},
                  solution: { acceptedAnswers: ["don't", 'do not'] },
                }),
              ],
            }),
          ],
        })
      )
    )

    fireEvent.change(type, { target: { value: 'SINGLE_CHOICE' } })
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Changing this question to a choice type will remove its accepted text answers.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(type).toHaveValue('TEXT')
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 1' })
    ).toHaveValue("don't")
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 2' })
    ).toHaveValue('do not')
  })

  it('should_reorder_and_remove_accepted_answers_and_enforce_the_answer_limit', async () => {
    const acceptedAnswers = Array.from(
      { length: 20 },
      (_, index) => `answer ${index + 1}`
    )
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'TEXT',
                  prompt: choiceDocument('Write a word.'),
                  configuration: {},
                  solution: { acceptedAnswers },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })

    renderEditor()
    expect(
      await screen.findByRole('textbox', { name: 'Accepted answer 1' })
    ).toHaveValue('answer 1')
    expect(
      screen.getByRole('button', { name: 'Add accepted answer' })
    ).toBeDisabled()
    fireEvent.click(
      screen.getByRole('button', { name: 'Move accepted answer 2 up' })
    )
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 1' })
    ).toHaveValue('answer 2')
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 2' })
    ).toHaveValue('answer 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove accepted answer 2' })
    )
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 2' })
    ).toHaveValue('answer 3')
    expect(
      screen.getByRole('button', { name: 'Add accepted answer' })
    ).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Add accepted answer' }))
    expect(
      screen.getByRole('textbox', { name: 'Accepted answer 20' })
    ).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'Add accepted answer' })
    ).toBeDisabled()
  })

  it('should_confirm_choice_to_text_conversion_and_keep_choice_when_canceled', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: 'Initial title',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: choiceDocument(''),
              material: choiceDocument(''),
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'SINGLE_CHOICE',
                  prompt: choiceDocument('Choose one.'),
                  options: [
                    { optionId: 'option-1', label: choiceDocument('First') },
                    { optionId: 'option-2', label: choiceDocument('Second') },
                  ],
                  solution: { correctOptionId: 'option-1' },
                  explanation: choiceDocument(''),
                },
              ],
            },
          ],
        },
      })

    renderEditor()
    const type = await screen.findByRole('combobox', {
      name: 'Question 1 type',
    })
    fireEvent.change(type, { target: { value: 'TEXT' } })
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Changing this question to a text answer will remove its choice options and selected answer.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(type).toHaveValue('SINGLE_CHOICE')
    expect(
      screen.getByRole('radio', { name: 'Correct answer option 1' })
    ).toBeChecked()
    expect(screen.getByRole('textbox', { name: 'Option 1' })).toHaveValue(
      'First'
    )

    fireEvent.change(type, { target: { value: 'TEXT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(
      await screen.findByRole('textbox', { name: 'Accepted answer 1' })
    ).toHaveValue('')
  })

  it('should_confirm_removing_a_question_with_an_answer_even_when_text_is_blank', async () => {
    const emptyDocument = choiceDocument('')
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          schemaVersion: 1,
          title: '',
          description: '',
          groups: [
            {
              groupId: 'group-1',
              title: '',
              instruction: emptyDocument,
              material: emptyDocument,
              questions: [
                {
                  questionId: 'question-1',
                  kind: 'MULTIPLE_CHOICE',
                  prompt: emptyDocument,
                  configuration: {
                    options: [
                      { optionId: 'option-1', label: emptyDocument },
                      { optionId: 'option-2', label: emptyDocument },
                    ],
                  },
                  solution: { correctOptionIds: ['option-1'] },
                  explanation: emptyDocument,
                },
              ],
            },
          ],
        },
      })

    renderEditor()
    expect(await screen.findByText('Question 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Remove$/ }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Delete this question, its answer options and correct answer?'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Question 1')).toBeInTheDocument()
  })

  it('should_keep_local_edits_on_revision_conflict_and_load_latest_only_after_confirmation', async () => {
    renderEditor()
    const title = await screen.findByRole('textbox', { name: 'Title' })
    fireEvent.change(title, { target: { value: 'My local title' } })

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Publish saved version' })
    ).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(
      await screen.findByText('This draft changed elsewhere')
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'My local title'
    )
    expect(toast.error).toHaveBeenCalledWith(
      'Draft revision changed; reload before saving'
    )
    expect(learningApi.saveDraft).toHaveBeenCalledWith('test-1', 4, {
      schemaVersion: 1,
      title: 'My local title',
      description: '',
      groups: [],
    })

    fireEvent.click(screen.getByRole('button', { name: 'Load latest draft' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Load the latest saved draft and discard the edits in this tab?'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
        'Updated by another editor'
      )
    )
    expect(
      screen.queryByText('This draft changed elsewhere')
    ).not.toBeInTheDocument()
  })

  it('should_lock_editor_inputs_while_loading_the_confirmed_latest_draft', async () => {
    let completeLatest:
      | ((draft: Awaited<ReturnType<typeof learningApi.getDraft>>) => void)
      | undefined
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValueOnce({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: draftContent,
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            completeLatest = resolve
          })
      )
    renderEditor()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'My local edit' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('This draft changed elsewhere')
    fireEvent.click(screen.getByRole('button', { name: 'Load latest draft' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Title' })).toBeDisabled()
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading latest draft…'
    )

    await act(async () => {
      completeLatest?.({
        testId: 'test-1',
        revision: 5,
        accessRevision: 3,
        content: { ...draftContent, title: 'Latest saved title' },
      })
    })

    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'Latest saved title'
    )
  })

  it('should_confirm_removing_a_named_group_even_when_it_has_no_questions_or_shared_text', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: {
          ...draftContent,
          groups: [
            {
              groupId: 'group-1',
              title: 'Named section',
              instruction: { schemaVersion: 1, type: 'doc', content: [] },
              material: { schemaVersion: 1, type: 'doc', content: [] },
              questions: [],
            },
          ],
        },
      })
    renderEditor()
    await screen.findByText('Group 1')
    fireEvent.click(screen.getByRole('button', { name: 'Remove group' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Delete this group and its 0 question(s)'
    )
  })

  it('should_keep_the_editor_open_until_a_publication_retry_ticket_is_resolved', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    let completeVisibility:
      | ((result: {
          testId: string
          accessRevision: number
          visibility: 'PUBLIC'
        }) => void)
      | undefined
    vi.spyOn(learningApi, 'issueVisibilityTicket').mockResolvedValue({
      ticket: 'visibility-ticket',
    })
    vi.spyOn(learningApi, 'changeVisibility').mockImplementation(
      () =>
        new Promise((resolve) => {
          completeVisibility = resolve
        })
    )
    renderEditor()
    const select = await screen.findByRole('combobox', {
      name: 'Set visibility',
    })
    fireEvent.click(select)
    fireEvent.click(await screen.findByRole('option', { name: 'Public' }))
    fireEvent.click(screen.getByRole('button', { name: 'Change visibility' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await screen.findByRole('button', { name: 'Changing…' })
    fireEvent.click(screen.getByRole('link', { name: 'View test' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Leaving now will discard the operation ticket needed to retry safely.'
    )
    expect(mocks.push).not.toHaveBeenCalled()
    await act(async () => {
      completeVisibility?.({
        testId: 'test-1',
        accessRevision: 3,
        visibility: 'PUBLIC',
      })
    })
  })

  it('should_not_show_a_save_success_toast_after_the_editor_unmounts', async () => {
    let completeSave:
      ((result: { testId: string; revision: number }) => void) | undefined
    vi.spyOn(learningApi, 'saveDraft').mockImplementation(
      () =>
        new Promise((resolve) => {
          completeSave = resolve
        })
    )
    const view = renderEditor()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Saved title' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(learningApi.saveDraft).toHaveBeenCalledTimes(1))
    view.unmount()

    await act(async () => {
      completeSave?.({ testId: 'test-1', revision: 5 })
    })

    expect(toast.success).not.toHaveBeenCalledWith('Draft saved.')
  })

  it('should_not_show_visibility_success_after_the_editor_unmounts', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    let completeVisibility:
      | ((result: {
          testId: string
          accessRevision: number
          visibility: 'PUBLIC'
        }) => void)
      | undefined
    vi.spyOn(learningApi, 'issueVisibilityTicket').mockResolvedValue({
      ticket: 'visibility-ticket',
    })
    vi.spyOn(learningApi, 'changeVisibility').mockImplementation(
      () =>
        new Promise((resolve) => {
          completeVisibility = resolve
        })
    )
    const view = renderEditor()
    const select = await screen.findByRole('combobox', {
      name: 'Set visibility',
    })
    fireEvent.click(select)
    fireEvent.click(await screen.findByRole('option', { name: 'Public' }))
    fireEvent.click(screen.getByRole('button', { name: 'Change visibility' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await screen.findByRole('button', { name: 'Changing…' })
    view.unmount()

    await act(async () => {
      completeVisibility?.({
        testId: 'test-1',
        accessRevision: 3,
        visibility: 'PUBLIC',
      })
    })

    expect(toast.success).not.toHaveBeenCalledWith(
      'Visibility changed to public.'
    )
  })

  it('should_keep_local_edits_savable_when_refresh_after_visibility_change_fails', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValueOnce({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: draftContent,
      })
      .mockRejectedValueOnce(new Error('Refresh failed'))
    vi.spyOn(learningApi, 'issueVisibilityTicket').mockResolvedValue({
      ticket: 'visibility-ticket',
    })
    vi.spyOn(learningApi, 'changeVisibility').mockResolvedValue({
      testId: 'test-1',
      accessRevision: 3,
      visibility: 'PUBLIC',
    })

    renderEditor()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'My local edit' },
    })
    const select = screen.getByRole('combobox', { name: 'Set visibility' })
    fireEvent.click(select)
    fireEvent.click(await screen.findByRole('option', { name: 'Public' }))
    fireEvent.click(screen.getByRole('button', { name: 'Change visibility' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))

    expect(
      await screen.findByText(/current revision could not be loaded/u)
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'My local edit'
    )
    expect(
      screen.queryByText('This draft changed elsewhere')
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled()
  })

  it('should_show_the_editor_skeleton_without_editable_fields_until_the_draft_is_loaded', async () => {
    let complete:
      | ((draft: Awaited<ReturnType<typeof learningApi.getDraft>>) => void)
      | undefined
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            complete = resolve
          })
      )
    renderEditor()
    expect(screen.getByRole('status')).toHaveTextContent('Loading test editor')
    expect(
      screen.queryByRole('textbox', { name: 'Title' })
    ).not.toBeInTheDocument()
    await waitFor(() => expect(learningApi.getDraft).toHaveBeenCalledTimes(1))
    await act(async () => {
      complete?.({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: draftContent,
      })
    })
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue(
      'Initial title'
    )
  })

  it('should_keep_the_visibility_select_controlled_when_a_value_is_chosen', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const scrollIntoViewDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollIntoView'
    )
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
    renderEditor()
    const select = await screen.findByRole('combobox', {
      name: 'Set visibility',
    })
    fireEvent.click(select)
    fireEvent.click(await screen.findByRole('option', { name: 'Public' }))

    await waitFor(() => expect(select).toHaveTextContent('Public'))
    expect(consoleError.mock.calls.flat().join(' ')).not.toMatch(
      /Select is changing from (un)?controlled/u
    )
    consoleError.mockRestore()
    if (scrollIntoViewDescriptor)
      Object.defineProperty(
        HTMLElement.prototype,
        'scrollIntoView',
        scrollIntoViewDescriptor
      )
    else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView
  })

  it('should_refresh_publication_issues_as_the_author_fixes_the_draft', async () => {
    vi.mocked(learningApi.getDraft)
      .mockReset()
      .mockResolvedValue({
        testId: 'test-1',
        revision: 4,
        accessRevision: 2,
        content: { ...draftContent, title: '' },
      })
    renderEditor()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Publish saved version' })
    )
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument()
    expect(screen.getByText('Add at least one question.')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), {
      target: { value: 'A complete title' },
    })

    await waitFor(() =>
      expect(screen.queryByText('Enter a title.')).not.toBeInTheDocument()
    )
    expect(screen.getByText('Add at least one question.')).toBeInTheDocument()
  })

  it('should_preserve_local_edits_when_the_saved_draft_is_refetched', async () => {
    const { client } = renderEditor()
    const title = await screen.findByRole('textbox', { name: 'Title' })
    fireEvent.change(title, { target: { value: 'Unsaved local title' } })

    await act(() =>
      client.invalidateQueries({
        queryKey: ['learning-test-draft', 'author-1', 'test-1'],
      })
    )

    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'Unsaved local title'
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
  })

  it('should_keep_newer_edits_dirty_when_an_earlier_save_finishes', async () => {
    let completeSave:
      ((value: { testId: string; revision: number }) => void) | undefined
    vi.mocked(learningApi.saveDraft).mockImplementation(
      () =>
        new Promise((resolve) => {
          completeSave = resolve
        })
    )
    renderEditor()
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Saved snapshot' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(learningApi.saveDraft).toHaveBeenCalledTimes(1))
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), {
      target: { value: 'Newer local edit' },
    })

    await act(async () => {
      completeSave?.({ testId: 'test-1', revision: 5 })
    })

    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'Newer local edit'
    )
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Draft saved.')
    )
  })
})
