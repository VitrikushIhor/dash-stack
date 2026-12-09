import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createEmptyDraft,
  documentFromText,
  duplicateQuestion,
} from './learning-content'
import {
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
    if (!initial) throw new Error('Expected an initial question')
    const question = {
      ...initial,
      solution: { correctOptionId: initial.options[0]?.optionId ?? null },
    }
    const duplicated = duplicateQuestion(question)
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
