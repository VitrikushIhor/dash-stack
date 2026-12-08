import { describe, expect, it } from 'vitest'
import {
  createEmptyDraft,
  createEmptyTextQuestion,
  documentFromText,
  duplicateQuestion,
  textFromDocument,
} from './learning-content'
import {
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import { MAX_TEXT_ANSWER_GRAPHEMES } from './learning-text-answer'
import { validatePublishableContent } from './validate-learning-publication'

describe('Learning test content', () => {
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

  it('should_preserve_supported_inline_marks_in_drafts_and_player_content', () => {
    const markedDocument = {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Important', marks: [{ type: 'bold' }] },
          ],
        },
      ],
    } as const
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    const question = group?.questions[0]
    if (!group || !question) throw new Error('Expected an initial question')
    if (question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')

    const parsedDraft = learningDraftSchema.parse({
      ...draft,
      groups: [
        {
          ...group,
          questions: [
            {
              ...question,
              options: question.options.map((option, index) =>
                index === 0 ? { ...option, label: markedDocument } : option
              ),
            },
          ],
        },
      ],
    })
    const parsedQuestion = parsedDraft.groups[0]?.questions[0]
    if (!parsedQuestion || parsedQuestion.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a parsed single-choice question')
    expect(parsedQuestion.options[0]?.label).toEqual(markedDocument)
    expect(textFromDocument(parsedQuestion.options[0]!.label)).toBe('Important')

    const parsedPlayer = playerContentSchema.parse({
      schemaVersion: 1,
      title: 'Test',
      description: '',
      groups: [
        {
          groupId: 'group',
          title: '',
          instruction: documentFromText(''),
          material: documentFromText(''),
          questions: [
            {
              questionId: 'question',
              kind: 'SINGLE_CHOICE',
              prompt: documentFromText('Prompt'),
              options: [{ optionId: 'option', label: markedDocument }],
            },
          ],
        },
      ],
    })
    const playerQuestion = parsedPlayer.groups[0]?.questions[0]
    if (!playerQuestion || playerQuestion.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a parsed single-choice player question')
    expect(playerQuestion.options[0]?.label).toEqual(markedDocument)
  })

  it.each([
    { marks: [{ type: 'strike' }] },
    { marks: [{ type: 'bold', level: 2 }] },
    { marks: [{ type: 'bold' }, { type: 'bold' }] },
  ])('should_reject_unsupported_or_duplicate_inline_marks', ({ marks }) => {
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    const question = group?.questions[0]
    if (!group || !question) throw new Error('Expected an initial question')

    const markedDocument = {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Label', marks }],
        },
      ],
    }
    const parsed = learningDraftSchema.safeParse({
      ...draft,
      groups: [
        {
          ...group,
          questions: [{ ...question, prompt: markedDocument }],
        },
      ],
    })

    expect(parsed.success).toBe(false)
    expect(
      playerContentSchema.safeParse({
        schemaVersion: 1,
        title: 'Test',
        description: '',
        groups: [
          {
            groupId: 'group',
            title: '',
            instruction: documentFromText(''),
            material: documentFromText(''),
            questions: [
              {
                questionId: 'question',
                kind: 'SINGLE_CHOICE',
                prompt: documentFromText('Prompt'),
                options: [{ optionId: 'option', label: markedDocument }],
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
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
    if (initial.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected single choice')
    const question = {
      ...initial,
      solution: { correctOptionId: initial.options[0]?.optionId ?? null },
    }
    const duplicated = duplicateQuestion(question)
    if (duplicated.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected single choice')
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

  it('should_allow_an_incomplete_text_question_in_a_draft_and_duplicate_its_answers', () => {
    const question = createEmptyTextQuestion()
    expect(question.kind).toBe('TEXT')
    expect(
      learningDraftSchema.safeParse({
        ...createEmptyDraft(),
        groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
      }).success
    ).toBe(true)
    if (question.kind !== 'TEXT') throw new Error('Expected text question')
    const duplicate = duplicateQuestion({
      ...question,
      solution: { acceptedAnswers: ['answer', 'answer'] },
    })
    expect(duplicate.questionId).not.toBe(question.questionId)
    expect(
      duplicate.kind === 'TEXT' && duplicate.solution.acceptedAnswers
    ).toEqual(['answer', 'answer'])
  })

  it('should_not_expose_text_solutions_in_player_content_and_should_parse_them_only_in_results', () => {
    const document = documentFromText('Prompt')
    const player = {
      schemaVersion: 1,
      title: 'Test',
      description: '',
      groups: [
        {
          groupId: 'group',
          title: '',
          instruction: documentFromText(''),
          material: documentFromText(''),
          questions: [{ questionId: 'text-1', kind: 'TEXT', prompt: document }],
        },
      ],
    }
    expect(playerContentSchema.safeParse(player).success).toBe(true)
    expect(
      playerContentSchema.safeParse({
        ...player,
        groups: [
          {
            ...player.groups[0]!,
            questions: [
              {
                ...player.groups[0]!.questions[0]!,
                solution: { acceptedAnswers: ['secret'] },
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    const result = {
      attemptId: 'attempt',
      resultCapability: null,
      submittedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      content: player,
      score: { earnedPoints: 0, maxPoints: 1, percentage: 0 },
      questions: [
        {
          questionId: 'text-1',
          kind: 'TEXT',
          text: null,
          acceptedAnswers: ['correct'],
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    expect(learningResultSchema.safeParse(result).success).toBe(true)
  })

  it('should_enforce_text_publication_alternatives_and_nfc_trim_case_normalization', () => {
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    if (!group) throw new Error('Expected an initial group')
    const question = createEmptyTextQuestion()
    if (question.kind !== 'TEXT') throw new Error('Expected text question')
    const textDraft = {
      ...draft,
      title: 'Test',
      groups: [
        {
          ...group,
          questions: [
            {
              ...question,
              prompt: documentFromText('Prompt'),
              solution: { acceptedAnswers: [" Don't ", 'do not'] },
            },
          ],
        },
      ],
    }
    expect(validatePublishableContent(textDraft)).toEqual([])
    expect(
      validatePublishableContent({
        ...textDraft,
        groups: [
          {
            ...textDraft.groups[0]!,
            questions: [
              {
                ...textDraft.groups[0]!.questions[0]!,
                solution: { acceptedAnswers: ['Will', ' will '] },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: accepted answers must be unique.')
  })

  it('should_reject_more_than_20_text_alternatives_at_the_draft_boundary', () => {
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    if (!group) throw new Error('Expected an initial group')
    const question = createEmptyTextQuestion()
    if (question.kind !== 'TEXT') throw new Error('Expected text question')
    const invalid = {
      ...draft,
      groups: [
        {
          ...group,
          questions: [
            {
              ...question,
              solution: {
                acceptedAnswers: Array.from(
                  { length: 21 },
                  (_, index) => `answer ${index}`
                ),
              },
            },
          ],
        },
      ],
    }
    expect(learningDraftSchema.safeParse(invalid).success).toBe(false)
  })

  it('should_reject_text_draft_answers_exceeding_500_graphemes_or_postgres_unicode_limits', () => {
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    if (!group) throw new Error('Expected an initial group')
    const question = createEmptyTextQuestion()
    if (question.kind !== 'TEXT') throw new Error('Expected text question')
    const makeDraft = (answer: string) => ({
      ...draft,
      groups: [
        {
          ...group,
          questions: [{ ...question, solution: { acceptedAnswers: [answer] } }],
        },
      ],
    })
    expect(
      learningDraftSchema.safeParse(
        makeDraft('😀'.repeat(MAX_TEXT_ANSWER_GRAPHEMES))
      ).success
    ).toBe(true)
    expect(
      learningDraftSchema.safeParse(
        makeDraft('😀'.repeat(MAX_TEXT_ANSWER_GRAPHEMES + 1))
      ).success
    ).toBe(false)
    expect(learningDraftSchema.safeParse(makeDraft('\u0000')).success).toBe(
      false
    )
    expect(learningDraftSchema.safeParse(makeDraft('\ud800')).success).toBe(
      false
    )
  })
})
