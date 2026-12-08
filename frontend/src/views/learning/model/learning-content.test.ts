import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  type LearningDraft,
  type LearningQuestion,
  changeQuestionKind,
  createEmptyDraft,
  documentFromText,
  duplicateQuestion,
  getGapPromptParagraphs,
  textFromGapPrompt,
} from './learning-content'
import {
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import { validatePublishableContent } from './validate-learning-publication'

describe('Learning test content', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_validate_text_player_content_and_answer_limits', () => {
    const document = { schemaVersion: 1, type: 'doc', content: [] }
    const content = {
      schemaVersion: 1,
      title: 'Text test',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: document,
          material: document,
          questions: [
            {
              questionId: 'question-1',
              kind: 'TEXT',
              prompt: document,
            },
          ],
        },
      ],
    }
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: '2026-12-07T10:00:00.000Z',
      expiresAt: '2026-12-10T10:00:00.000Z',
      content,
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: 'question-1',
          kind: 'TEXT',
          text: 'Answer',
          acceptedAnswers: ['Answer'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }

    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(learningResultSchema.safeParse(result).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0], text: null }],
      }).success
    ).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0], text: '   ' }],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0], acceptedAnswers: ['  '] }],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0],
            acceptedAnswers: ['answer', ' ANSWER '],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0], text: '😀'.repeat(501) }],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0], text: '\u0000' }],
      }).success
    ).toBe(false)
  })

  it('should_accept_multiple_choice_questions_in_a_saved_draft', () => {
    const document = documentFromText('Select all correct answers')
    const input: unknown = {
      schemaVersion: 1,
      title: 'Multiple choice draft',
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
              prompt: document,
              configuration: {
                options: [
                  { optionId: 'option-1', label: documentFromText('First') },
                  { optionId: 'option-2', label: documentFromText('Second') },
                ],
              },
              solution: { correctOptionIds: ['option-2'] },
              explanation: documentFromText('Both can be correct.'),
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(input).success).toBe(true)
  })

  it('should_preserve_incomplete_and_duplicate_text_answers_in_a_saved_draft', () => {
    const input: unknown = {
      schemaVersion: 1,
      title: 'Text answer draft',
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
              prompt: documentFromText('Write the answer.'),
              configuration: {},
              solution: {
                acceptedAnswers: ['', 'café', 'cafe\u0301'],
              },
              explanation: documentFromText(''),
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(input).success).toBe(true)
  })

  it('should_accept_incomplete_mixed_gap_definitions_in_a_saved_draft', () => {
    const input: unknown = {
      schemaVersion: 1,
      title: 'Gap draft',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: documentFromText(''),
          material: documentFromText(''),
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
                      { type: 'text', text: ' you ' },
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
                      { optionId: 'option-1', label: documentFromText('') },
                    ],
                  },
                ],
              },
              solution: {
                gaps: [
                  { gapId: 'gap-text', mode: 'TEXT', acceptedAnswers: [''] },
                  {
                    gapId: 'gap-select',
                    mode: 'SELECT',
                    correctOptionId: null,
                  },
                ],
              },
              explanation: documentFromText(''),
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(input).success).toBe(true)
  })

  it('should_accept_incomplete_matching_pairs_in_a_saved_draft', () => {
    const emptyDocument = documentFromText('')
    const input: unknown = {
      schemaVersion: 1,
      title: 'Matching draft',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: emptyDocument,
          material: emptyDocument,
          questions: [
            {
              questionId: 'question-match',
              kind: 'MATCHING',
              prompt: emptyDocument,
              configuration: {
                left: [{ elementId: 'left-1', label: emptyDocument }],
                right: [{ elementId: 'right-1', label: emptyDocument }],
              },
              solution: { pairs: [] },
              explanation: emptyDocument,
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(input).success).toBe(true)
  })

  it('should_duplicate_matching_questions_with_fresh_element_ids_and_pairs', () => {
    let nextId = 1
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => `generated-${nextId++}`),
    })
    const question: LearningQuestion = {
      questionId: 'question-match',
      kind: 'MATCHING',
      prompt: documentFromText('Match the pairs.'),
      configuration: {
        left: [
          { elementId: 'left-1', label: documentFromText('one') },
          { elementId: 'left-2', label: documentFromText('two') },
        ],
        right: [
          { elementId: 'right-1', label: documentFromText('uno') },
          { elementId: 'right-2', label: documentFromText('dos') },
        ],
      },
      solution: {
        pairs: [
          { leftId: 'left-1', rightId: 'right-2' },
          { leftId: 'left-2', rightId: 'right-1' },
        ],
      },
      explanation: documentFromText(''),
    }

    const duplicate = duplicateQuestion(question)

    expect(duplicate).toMatchObject({
      questionId: 'generated-5',
      kind: 'MATCHING',
      configuration: {
        left: [{ elementId: 'generated-1' }, { elementId: 'generated-2' }],
        right: [{ elementId: 'generated-3' }, { elementId: 'generated-4' }],
      },
      solution: {
        pairs: [
          { leftId: 'generated-1', rightId: 'generated-4' },
          { leftId: 'generated-2', rightId: 'generated-3' },
        ],
      },
    })
  })

  it('should_reject_matching_duplicates_with_unknown_pair_references', () => {
    const question: LearningQuestion = {
      questionId: 'matching-question',
      kind: 'MATCHING',
      prompt: documentFromText('Match these.'),
      configuration: {
        left: [{ elementId: 'left-1', label: documentFromText('one') }],
        right: [{ elementId: 'right-1', label: documentFromText('uno') }],
      },
      solution: {
        pairs: [{ leftId: 'missing-left', rightId: 'right-1' }],
      },
      explanation: documentFromText(''),
    }

    expect(() => duplicateQuestion(question)).toThrow(
      'Cannot duplicate a matching question with unknown element IDs.'
    )
  })

  it('should_change_matching_questions_to_text_and_preserve_prompt', () => {
    const question: LearningQuestion = {
      questionId: 'question-match',
      kind: 'MATCHING',
      prompt: documentFromText('Match the pairs.'),
      configuration: { left: [], right: [] },
      solution: { pairs: [] },
      explanation: documentFromText('Explanation'),
    }

    const textQuestion = changeQuestionKind(question, 'TEXT')

    expect(textQuestion).toMatchObject({
      questionId: 'question-match',
      kind: 'TEXT',
      prompt: documentFromText('Match the pairs.'),
      solution: { acceptedAnswers: [''] },
      explanation: documentFromText('Explanation'),
    })
  })

  it('should_accept_gap_markers_inside_list_item_paragraphs', () => {
    const input: unknown = {
      schemaVersion: 1,
      title: 'List gap draft',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: documentFromText(''),
          material: documentFromText(''),
          questions: [
            {
              questionId: 'question-1',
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
                              { type: 'text', text: 'First, ' },
                              { type: 'gap', gapId: 'gap-1' },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              configuration: {
                gaps: [{ gapId: 'gap-1', mode: 'TEXT' }],
              },
              solution: {
                gaps: [{ gapId: 'gap-1', mode: 'TEXT', acceptedAnswers: [] }],
              },
              explanation: documentFromText(''),
            },
          ],
        },
      ],
    }

    const parsed = learningDraftSchema.safeParse(input)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    const question = parsed.data.groups[0]?.questions[0]
    if (question?.kind !== 'GAPS') throw new Error('Expected a gaps question')
    expect(getGapPromptParagraphs(question.prompt)).toHaveLength(1)
    expect(textFromGapPrompt(question.prompt)).toBe('First, ')
  })

  it('should_validate_player_gap_ids_inside_list_item_paragraphs', () => {
    const emptyDocument = documentFromText('')
    const question = {
      questionId: 'question-1',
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
                      { type: 'text', text: 'First, ' },
                      { type: 'gap', gapId: 'gap-1' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
    }
    const content = {
      schemaVersion: 1,
      title: 'List gap player',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: emptyDocument,
          material: emptyDocument,
          questions: [question],
        },
      ],
    }

    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(
      playerContentSchema.safeParse({
        ...content,
        groups: [
          {
            ...content.groups[0],
            questions: [
              {
                ...question,
                prompt: { schemaVersion: 1, type: 'doc', content: [] },
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })

  it.each([
    {
      prompt: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'gap', gapId: 'different-gap' }],
          },
        ],
      },
      configurationGaps: [{ gapId: 'gap-1', mode: 'TEXT' }],
      solutionGaps: [
        { gapId: 'gap-1', mode: 'TEXT', acceptedAnswers: ['yes'] },
      ],
    },
    {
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
      configurationGaps: [{ gapId: 'gap-1', mode: 'TEXT' }],
      solutionGaps: [],
    },
    {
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
      configurationGaps: [{ gapId: 'gap-1', mode: 'TEXT' }],
      solutionGaps: [{ gapId: 'gap-1', mode: 'SELECT', correctOptionId: null }],
    },
    {
      prompt: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'gap', gapId: '   ' }],
          },
        ],
      },
      configurationGaps: [{ gapId: '   ', mode: 'TEXT' }],
      solutionGaps: [{ gapId: '   ', mode: 'TEXT', acceptedAnswers: [] }],
    },
  ])(
    'should_reject_gap_drafts_when_prompt_or_solution_ids_do_not_match',
    ({ prompt, configurationGaps, solutionGaps }) => {
      const input: unknown = {
        schemaVersion: 1,
        title: '',
        description: '',
        groups: [
          {
            groupId: 'group-1',
            title: '',
            instruction: documentFromText(''),
            material: documentFromText(''),
            questions: [
              {
                questionId: 'question-1',
                kind: 'GAPS',
                prompt,
                configuration: { gaps: configurationGaps },
                solution: { gaps: solutionGaps },
                explanation: documentFromText(''),
              },
            ],
          },
        ],
      }

      expect(learningDraftSchema.safeParse(input).success).toBe(false)
    }
  )

  it('should_duplicate_gap_questions_with_new_gap_and_option_ids', () => {
    let nextId = 1
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => `generated-${nextId++}`),
    })
    const question: LearningQuestion = {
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
              { type: 'gap', gapId: 'text-gap' },
              { type: 'text', text: ' ' },
              { type: 'gap', gapId: 'select-gap' },
            ],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'gap', gapId: 'second-select-gap' }],
                  },
                ],
              },
            ],
          },
        ],
      },
      configuration: {
        gaps: [
          { gapId: 'text-gap', mode: 'TEXT' },
          {
            gapId: 'select-gap',
            mode: 'SELECT',
            options: [
              { optionId: 'option-a', label: documentFromText('A') },
              { optionId: 'option-b', label: documentFromText('B') },
            ],
          },
          {
            gapId: 'second-select-gap',
            mode: 'SELECT',
            options: [
              { optionId: 'option-a', label: documentFromText('Same ID A') },
              { optionId: 'option-b', label: documentFromText('Same ID B') },
            ],
          },
        ],
      },
      solution: {
        gaps: [
          { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: ['answer'] },
          {
            gapId: 'select-gap',
            mode: 'SELECT',
            correctOptionId: 'option-b',
          },
          {
            gapId: 'second-select-gap',
            mode: 'SELECT',
            correctOptionId: 'option-a',
          },
        ],
      },
      explanation: documentFromText(''),
    }

    const duplicate = duplicateQuestion(question)
    if (duplicate.kind !== 'GAPS') throw new Error('Expected a gaps question')
    expect(duplicate.questionId).toBe('generated-8')
    expect(duplicate.configuration.gaps.map(({ gapId }) => gapId)).toEqual([
      'generated-1',
      'generated-2',
      'generated-3',
    ])
    expect(duplicate.configuration.gaps[1]).toMatchObject({
      options: [{ optionId: 'generated-4' }, { optionId: 'generated-5' }],
    })
    expect(duplicate.configuration.gaps[2]).toMatchObject({
      options: [{ optionId: 'generated-6' }, { optionId: 'generated-7' }],
    })
    expect(duplicate.prompt.content[0]?.type).toBe('paragraph')
    if (duplicate.prompt.content[0]?.type !== 'paragraph')
      throw new Error('Expected the first gap prompt block to be a paragraph')
    expect(duplicate.prompt.content[0].content).toEqual([
      { type: 'text', text: 'I ' },
      { type: 'gap', gapId: 'generated-1' },
      { type: 'text', text: ' ' },
      { type: 'gap', gapId: 'generated-2' },
    ])
    expect(duplicate.prompt.content[1]).toMatchObject({
      type: 'bulletList',
      content: [
        {
          content: [
            {
              content: [{ type: 'gap', gapId: 'generated-3' }],
            },
          ],
        },
      ],
    })
    expect(duplicate.solution.gaps).toEqual([
      { gapId: 'generated-1', mode: 'TEXT', acceptedAnswers: ['answer'] },
      {
        gapId: 'generated-2',
        mode: 'SELECT',
        correctOptionId: 'generated-5',
      },
      {
        gapId: 'generated-3',
        mode: 'SELECT',
        correctOptionId: 'generated-6',
      },
    ])
  })

  it('should_preserve_prompt_text_but_remove_gap_nodes_when_changing_to_text', () => {
    const question: LearningQuestion = {
      questionId: 'question-gaps',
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
              { type: 'text', text: ' you.' },
            ],
          },
        ],
      },
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
      solution: {
        gaps: [{ gapId: 'gap-1', mode: 'TEXT', acceptedAnswers: ['will'] }],
      },
      explanation: documentFromText('Use future tense.'),
    }

    const textQuestion = changeQuestionKind(question, 'TEXT')

    expect(textQuestion).toMatchObject({
      questionId: 'question-gaps',
      kind: 'TEXT',
      configuration: {},
      solution: { acceptedAnswers: [''] },
      explanation: documentFromText('Use future tense.'),
    })
    if (textQuestion.kind !== 'TEXT')
      throw new Error('Expected a text question')
    expect(
      textQuestion.prompt.content
        .flatMap((paragraph) => paragraph.content.map(({ text }) => text))
        .join('')
    ).toBe('I  you.')
  })

  it('should_flatten_list_prompt_formatting_when_changing_gaps_to_text', () => {
    const question: LearningQuestion = {
      questionId: 'question-list-gaps',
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
                      { type: 'text', text: 'First ' },
                      { type: 'gap', gapId: 'gap-1' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
      solution: {
        gaps: [{ gapId: 'gap-1', mode: 'TEXT', acceptedAnswers: ['one'] }],
      },
      explanation: documentFromText(''),
    }

    const textQuestion = changeQuestionKind(question, 'TEXT')

    expect(textQuestion.kind).toBe('TEXT')
    expect(textQuestion.prompt.content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'First ' }] },
    ])
  })

  it('should_preserve_a_question_when_its_kind_is_unchanged', () => {
    const question: LearningQuestion = {
      questionId: 'question-gaps',
      kind: 'GAPS',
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
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
      solution: {
        gaps: [{ gapId: 'gap-1', mode: 'TEXT', acceptedAnswers: ['answer'] }],
      },
      explanation: documentFromText(''),
    }

    expect(changeQuestionKind(question, 'GAPS')).toBe(question)
  })

  it('should_validate_text_question_answers_at_publication', () => {
    const base = createEmptyDraft()
    const textQuestion: LearningQuestion = {
      questionId: 'question-text',
      kind: 'TEXT',
      prompt: documentFromText('Write the negative form of do.'),
      configuration: {},
      solution: { acceptedAnswers: ['  ', "don't", 'DON’T'] },
      explanation: documentFromText(''),
    }
    const draft = {
      ...base,
      title: 'Text answer test',
      groups: [
        {
          ...base.groups[0]!,
          questions: [textQuestion],
        },
      ],
    }

    expect(validatePublishableContent(draft)).toEqual([
      'Question 1: accepted answers must not be blank.',
    ])
    expect(
      validatePublishableContent({
        ...draft,
        groups: [
          {
            ...draft.groups[0]!,
            questions: [
              {
                ...textQuestion,
                solution: { acceptedAnswers: ['café', 'cafe\u0301'] },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: accepted answers must be unique.')
    expect(
      validatePublishableContent({
        ...draft,
        groups: [
          {
            ...draft.groups[0]!,
            questions: [
              {
                ...textQuestion,
                solution: { acceptedAnswers: ["don't", 'do not'] },
              },
            ],
          },
        ],
      })
    ).toEqual([])
  })

  it('should_validate_mixed_gap_answers_at_publication', () => {
    const base = createEmptyDraft()
    const question: LearningQuestion = {
      questionId: 'question-gaps',
      kind: 'GAPS',
      prompt: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'I ' },
              { type: 'gap', gapId: 'text-gap' },
              { type: 'text', text: ' ' },
              { type: 'gap', gapId: 'select-gap' },
            ],
          },
        ],
      },
      configuration: {
        gaps: [
          { gapId: 'text-gap', mode: 'TEXT' },
          {
            gapId: 'select-gap',
            mode: 'SELECT',
            options: [
              { optionId: 'a', label: documentFromText('when') },
              { optionId: 'b', label: documentFromText('until') },
            ],
          },
        ],
      },
      solution: {
        gaps: [
          { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: ['will'] },
          { gapId: 'select-gap', mode: 'SELECT', correctOptionId: 'a' },
        ],
      },
      explanation: documentFromText(''),
    }
    const content = {
      ...base,
      title: 'Gap test',
      groups: [{ ...base.groups[0]!, questions: [question] }],
    }

    expect(validatePublishableContent(content)).toEqual([])
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...question,
                solution: {
                  gaps: [
                    { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: [' '] },
                    {
                      gapId: 'select-gap',
                      mode: 'SELECT',
                      correctOptionId: null,
                    },
                  ],
                },
                configuration: {
                  gaps: [
                    { gapId: 'text-gap', mode: 'TEXT' },
                    {
                      gapId: 'select-gap',
                      mode: 'SELECT',
                      options: [
                        { optionId: 'a', label: documentFromText('when') },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        ],
      })
    ).toEqual([
      'Question 1: gap 1 accepted answers must not be blank.',
      'Question 1: gap 2 needs between 2 and 10 options.',
      'Question 1: choose the correct option for gap 2.',
    ])
  })

  it('should_validate_matching_pairs_and_allow_no_redundant_prompt', () => {
    const base = createEmptyDraft()
    const matchingQuestion: LearningQuestion = {
      questionId: 'matching-question',
      kind: 'MATCHING',
      prompt: documentFromText('Match each word.'),
      configuration: {
        left: [
          { elementId: 'left-1', label: documentFromText('one') },
          { elementId: 'left-2', label: documentFromText('two') },
        ],
        right: [
          { elementId: 'right-1', label: documentFromText('uno') },
          { elementId: 'right-2', label: documentFromText('dos') },
        ],
      },
      solution: {
        pairs: [
          { leftId: 'left-1', rightId: 'right-2' },
          { leftId: 'left-2', rightId: 'right-1' },
        ],
      },
      explanation: documentFromText(''),
    }
    const content: LearningDraft = {
      ...base,
      title: 'Matching test',
      groups: [
        {
          ...base.groups[0]!,
          questions: [matchingQuestion],
        },
      ],
    }

    expect(validatePublishableContent(content)).toEqual([])
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [{ ...matchingQuestion, prompt: documentFromText('') }],
          },
        ],
      })
    ).toEqual([])
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...matchingQuestion,
                solution: { pairs: [matchingQuestion.solution.pairs[0]!] },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: complete every matching pair.')
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...matchingQuestion,
                configuration: {
                  ...matchingQuestion.configuration,
                  left: [
                    { elementId: 'left-1', label: documentFromText('same') },
                    { elementId: 'left-2', label: documentFromText(' same ') },
                  ],
                },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: labels on each matching side must be unique.')
  })

  it('should_create_two_unanswered_choice_options_when_converting_text_questions', () => {
    const question: LearningQuestion = {
      questionId: 'question-text',
      kind: 'TEXT',
      prompt: documentFromText('Write the answer.'),
      configuration: {},
      solution: { acceptedAnswers: ['answer'] },
      explanation: documentFromText('Explanation'),
    }

    const multipleChoice = changeQuestionKind(question, 'MULTIPLE_CHOICE')
    if (multipleChoice.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected a multiple-choice question')
    expect(multipleChoice.questionId).toBe(question.questionId)
    expect(multipleChoice.prompt).toEqual(question.prompt)
    expect(multipleChoice.explanation).toEqual(question.explanation)
    expect(multipleChoice.configuration.options).toHaveLength(2)
    expect(multipleChoice.solution.correctOptionIds).toEqual([])
  })

  it('should_duplicate_multiple_choice_answers_with_remapped_option_ids', () => {
    const document = documentFromText('Select all correct answers')
    const question = {
      questionId: 'question-1',
      kind: 'MULTIPLE_CHOICE',
      prompt: document,
      configuration: {
        options: [
          { optionId: 'option-1', label: documentFromText('First') },
          { optionId: 'option-2', label: documentFromText('Second') },
        ],
      },
      solution: { correctOptionIds: ['option-1', 'option-2'] },
      explanation: document,
    } satisfies LearningQuestion

    const duplicate = duplicateQuestion(question)
    if (duplicate.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected a multiple-choice duplicate')
    const duplicateOptionIds = duplicate.configuration.options.map(
      (option) => option.optionId
    )

    expect(duplicate.questionId).not.toBe(question.questionId)
    expect(duplicateOptionIds).not.toEqual(['option-1', 'option-2'])
    expect(duplicate.solution.correctOptionIds).toEqual(duplicateOptionIds)
  })

  it('should_drop_unmatched_multiple_choice_answers_when_duplicating_a_draft', () => {
    const question: LearningQuestion = {
      questionId: 'question-1',
      kind: 'MULTIPLE_CHOICE',
      prompt: documentFromText('Select all correct answers'),
      configuration: {
        options: [
          { optionId: 'option-1', label: documentFromText('First') },
          { optionId: 'option-2', label: documentFromText('Second') },
        ],
      },
      solution: { correctOptionIds: ['missing-option'] },
      explanation: documentFromText(''),
    }

    const duplicate = duplicateQuestion(question)
    if (duplicate.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected a multiple-choice duplicate')

    expect(duplicate.solution.correctOptionIds).toEqual([])
  })

  it('should_require_a_valid_multiple_choice_answer_before_publication', () => {
    const draft = createEmptyDraft()
    const singleChoice = draft.groups[0]?.questions[0]
    if (!singleChoice || singleChoice.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected an initial single-choice question')
    const multipleChoice: LearningQuestion = {
      questionId: singleChoice.questionId,
      kind: 'MULTIPLE_CHOICE',
      prompt: documentFromText('Select every correct answer.'),
      configuration: {
        options: singleChoice.options.map((option, index) => ({
          ...option,
          label: documentFromText(`Option ${index + 1}`),
        })),
      },
      solution: { correctOptionIds: [] },
      explanation: singleChoice.explanation,
    }
    const content = {
      ...draft,
      title: 'Multiple choice',
      groups: [
        {
          ...draft.groups[0]!,
          questions: [multipleChoice],
        },
      ],
    }

    expect(validatePublishableContent(content)).toContain(
      'Question 1: choose at least one correct option.'
    )
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...multipleChoice,
                solution: {
                  correctOptionIds: [
                    multipleChoice.configuration.options[0]!.optionId,
                  ],
                },
              },
            ],
          },
        ],
      })
    ).not.toContain('Question 1: choose at least one correct option.')
  })

  it('should_parse_text_results_when_grapheme_validation_is_unavailable', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
    const document = { schemaVersion: 1, type: 'doc', content: [] }
    const content = {
      schemaVersion: 1,
      title: 'Text test',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: document,
          material: document,
          questions: [
            { questionId: 'question-1', kind: 'TEXT', prompt: document },
          ],
        },
      ],
    }
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: '2026-12-07T10:00:00.000Z',
      expiresAt: '2026-12-10T10:00:00.000Z',
      content,
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: 'question-1',
          kind: 'TEXT',
          text: 'Answer',
          acceptedAnswers: ['Answer'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    expect(learningResultSchema.safeParse(result).success).toBe(true)
  })

  it('should_validate_multiple_choice_player_content_and_result_option_ids', () => {
    const document = { schemaVersion: 1, type: 'doc', content: [] }
    const content = {
      schemaVersion: 1,
      title: 'Multiple choice test',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: document,
          material: document,
          questions: [
            {
              questionId: 'question-1',
              kind: 'MULTIPLE_CHOICE',
              prompt: document,
              options: [
                { optionId: 'option-1', label: document },
                { optionId: 'option-2', label: document },
              ],
            },
          ],
        },
      ],
    }
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: '2026-12-07T10:00:00.000Z',
      expiresAt: '2026-12-10T10:00:00.000Z',
      content,
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: 'question-1',
          kind: 'MULTIPLE_CHOICE',
          selectedOptionIds: ['option-1'],
          correctOptionIds: ['option-1'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }

    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(
      playerContentSchema.safeParse({
        ...content,
        groups: [
          {
            ...content.groups[0],
            questions: [
              ...content.groups[0].questions,
              content.groups[0].questions[0],
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(learningResultSchema.safeParse(result).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0],
            correctOptionIds: ['missing-option'],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({ ...result, questions: [] }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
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
      }).success
    ).toBe(false)
  })

  it('should_convert_multiline_text_to_the_supported_paragraph_document', () => {
    expect(documentFromText('First line\n\nSecond line')).toEqual({
      schemaVersion: 1,
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'First line' }] },
        { type: 'paragraph', content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second line' }] },
      ],
    })
  })

  it('should_report_publish_requirements_for_incomplete_content', () => {
    expect(validatePublishableContent(createEmptyDraft())).toContain(
      'Enter a title.'
    )
  })

  it('should_count_title_limits_in_graphemes_including_emoji', () => {
    const content = { ...createEmptyDraft(), title: '😀'.repeat(200) }
    expect(validatePublishableContent(content)).not.toContain(
      'The title must be 200 characters or fewer.'
    )
    expect(
      validatePublishableContent({ ...content, title: '😀'.repeat(201) })
    ).toContain('The title must be 200 characters or fewer.')
  })

  it('should_duplicate_a_question_with_new_ids_and_a_valid_correct_option', () => {
    const initial = createEmptyDraft().groups[0]?.questions[0]
    if (!initial || initial.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected an initial single-choice question')
    const question = {
      ...initial,
      solution: { correctOptionId: initial.options[0]?.optionId ?? null },
    }
    const duplicated = duplicateQuestion(question)
    if (duplicated.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice duplicate')
    expect(duplicated.questionId).not.toBe(question.questionId)
    expect(duplicated.options.map((option) => option.optionId)).not.toEqual(
      question.options.map((option) => option.optionId)
    )
    expect(duplicated.solution.correctOptionId).toBe(
      duplicated.options[0]?.optionId
    )
    expect(duplicated.solution.correctOptionId).not.toBe(
      question.solution.correctOptionId
    )
  })
})
