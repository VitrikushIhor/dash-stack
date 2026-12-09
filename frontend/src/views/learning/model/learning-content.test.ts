import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  changeQuestionKind,
  createEmptyDraft,
  documentFromText,
  duplicateQuestion,
} from './learning-content'
import {
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import { validatePublishableContent } from './validate-learning-publication'

describe('Learning test content', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_clear_choice_configuration_when_changing_question_kind', () => {
    const question: LearningQuestion = {
      questionId: 'question-1',
      kind: 'MULTIPLE_CHOICE',
      prompt: documentFromText('Choose every valid answer'),
      configuration: {
        options: [
          { optionId: 'option-1', label: documentFromText('First') },
          { optionId: 'option-2', label: documentFromText('Second') },
        ],
      },
      solution: { correctOptionIds: ['option-2'] },
      explanation: documentFromText('The second answer is correct.'),
    }

    expect(changeQuestionKind(question, 'SINGLE_CHOICE')).toEqual({
      questionId: 'question-1',
      kind: 'SINGLE_CHOICE',
      prompt: question.prompt,
      options: [],
      solution: { correctOptionId: null },
      explanation: question.explanation,
    })
  })

  it('should_clear_choice_configuration_when_switching_to_multiple_choice', () => {
    const question: LearningQuestion = {
      questionId: 'question-1',
      kind: 'SINGLE_CHOICE',
      prompt: documentFromText('Choose one answer'),
      options: [
        { optionId: 'option-1', label: documentFromText('First') },
        { optionId: 'option-2', label: documentFromText('Second') },
      ],
      solution: { correctOptionId: 'option-1' },
      explanation: documentFromText('The first answer is correct.'),
    }

    expect(changeQuestionKind(question, 'MULTIPLE_CHOICE')).toEqual({
      questionId: 'question-1',
      kind: 'MULTIPLE_CHOICE',
      prompt: question.prompt,
      configuration: { options: [] },
      solution: { correctOptionIds: [] },
      explanation: question.explanation,
    })
  })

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

  it('should_reset_choice_configuration_when_converting_text_questions', () => {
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
    expect(multipleChoice.configuration.options).toEqual([])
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

  it('should_preserve_text_answers_when_duplicating_a_question', () => {
    const question: LearningQuestion = {
      questionId: 'question-text',
      kind: 'TEXT',
      prompt: documentFromText('Enter an answer'),
      configuration: {},
      solution: { acceptedAnswers: ['first answer', 'another answer'] },
      explanation: documentFromText('Both answers are accepted.'),
    }

    const duplicate = duplicateQuestion(question)

    expect(duplicate.questionId).not.toBe(question.questionId)
    expect(duplicate).toEqual({ ...question, questionId: duplicate.questionId })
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

  it('should_parse_text_results_when_grapheme_validation_is_unavailable', async () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
    vi.resetModules()
    const { learningResultSchema: schemaWithoutSegmenter } =
      await import('./learning-content.schema')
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
          text: '😀'.repeat(501),
          acceptedAnswers: ['Answer'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    expect(schemaWithoutSegmenter.safeParse(result).success).toBe(true)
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
