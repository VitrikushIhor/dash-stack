import { describe, expect, it } from 'vitest'
import {
  createEmptyDraft,
  createEmptyGapsQuestion,
  createEmptyMultipleChoiceQuestion,
  createEmptyTextQuestion,
  documentFromText,
  duplicateQuestion,
} from './learning-content'
import {
  LEARNING_DOCUMENT_LIMITS,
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

  it('should_allow_an_incomplete_multiple_choice_draft_and_remap_its_solution_when_duplicated', () => {
    const question = createEmptyMultipleChoiceQuestion()
    expect(question.kind).toBe('MULTIPLE_CHOICE')
    expect(
      learningDraftSchema.safeParse({
        ...createEmptyDraft(),
        groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
      }).success
    ).toBe(true)
    if (question.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected multiple choice question')
    const correctOptionIds = question.configuration.options.map(
      (option) => option.optionId
    )
    const source = {
      ...question,
      solution: { correctOptionIds },
    }
    const duplicate = duplicateQuestion(source)
    if (duplicate.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected multiple choice duplicate')
    expect(duplicate.questionId).not.toBe(source.questionId)
    expect(
      duplicate.configuration.options.map((option) => option.optionId)
    ).not.toEqual(source.configuration.options.map((option) => option.optionId))
    expect(duplicate.solution.correctOptionIds).toEqual(
      duplicate.configuration.options.map((option) => option.optionId)
    )
  })

  it('should_accept_supported_inline_marks_in_choice_option_labels', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const markedLabel = {
      ...documentFromText('Answer'),
      content: [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'text' as const,
              text: 'Answer',
              marks: [{ type: 'bold' as const }],
            },
          ],
        },
      ],
    }
    const markedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...question,
              options: [{ ...question.options[0]!, label: markedLabel }],
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(markedDraft).success).toBe(true)
    expect(
      playerContentSchema.safeParse({
        schemaVersion: 1,
        title: 'Choice',
        description: '',
        groups: [
          {
            groupId: 'group-1',
            title: '',
            instruction: documentFromText(''),
            material: documentFromText(''),
            questions: [
              {
                questionId: question.questionId,
                kind: 'SINGLE_CHOICE',
                prompt: question.prompt,
                options: [
                  {
                    optionId: question.options[0]!.optionId,
                    label: markedLabel,
                  },
                ],
              },
            ],
          },
        ],
      }).success
    ).toBe(true)
  })

  it('should_reject_choice_option_labels_over_the_document_byte_limit', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const oversizedLabel = documentFromText('a'.repeat(1_048_576))
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...question,
              options: [{ ...question.options[0]!, label: oversizedLabel }],
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_reject_choice_option_labels_over_the_document_node_limit', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const oversizedLabel = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: Array.from({ length: 5_000 }, () => ({
        type: 'paragraph' as const,
        content: [{ type: 'text' as const, text: 'a' }],
      })),
    }
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...question,
              options: [{ ...question.options[0]!, label: oversizedLabel }],
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_accept_choice_option_labels_at_document_size_and_node_limits', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const draftWithLabel = (
      label: (typeof question.options)[number]['label']
    ) => ({
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...question,
              options: [{ ...question.options[0]!, label }],
            },
          ],
        },
      ],
    })
    const labelWithText = (text: string) => ({
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text }],
        },
      ],
    })
    const sizeBoundaryLabel = labelWithText(
      'a'.repeat(
        LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES -
          new TextEncoder().encode(JSON.stringify(labelWithText(''))).byteLength
      )
    )
    const nodeBoundaryLabel = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        ...Array.from({ length: 4_999 }, () => ({
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: 'a' }],
        })),
        { type: 'paragraph' as const, content: [] },
      ],
    }

    expect(
      new TextEncoder().encode(JSON.stringify(sizeBoundaryLabel)).byteLength
    ).toBe(LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES)
    expect(
      learningDraftSchema.safeParse(draftWithLabel(sizeBoundaryLabel)).success
    ).toBe(true)
    expect(
      learningDraftSchema.safeParse(draftWithLabel(nodeBoundaryLabel)).success
    ).toBe(true)
  })

  it('should_reject_regular_documents_over_backend_byte_limit', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const oversizedPrompt = documentFromText('a'.repeat(1_048_576))
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt: oversizedPrompt }],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_reject_regular_documents_over_backend_node_limit', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const oversizedPrompt = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: Array.from({ length: 5_000 }, () => ({
        type: 'paragraph' as const,
        content: [{ type: 'text' as const, text: 'a' }],
      })),
    }
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt: oversizedPrompt }],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_reject_gap_prompts_over_backend_byte_limit', () => {
    const draft = createEmptyDraft()
    const question = createEmptyGapsQuestion()
    const oversizedPrompt = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: 'a'.repeat(1_048_576) }],
        },
      ],
    }
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt: oversizedPrompt }],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_reject_gap_prompts_over_backend_node_limit_in_nested_lists', () => {
    const draft = createEmptyDraft()
    const question = createEmptyGapsQuestion()
    const oversizedPrompt = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'bulletList' as const,
          content: Array.from({ length: 2_000 }, () => ({
            type: 'listItem' as const,
            content: [
              {
                type: 'paragraph' as const,
                content: [{ type: 'text' as const, text: 'a' }],
              },
              {
                type: 'paragraph' as const,
                content: [{ type: 'text' as const, text: 'b' }],
              },
            ],
          })),
        },
      ],
    }
    const oversizedDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt: oversizedPrompt }],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(oversizedDraft).success).toBe(false)
  })

  it('should_accept_regular_documents_at_backend_document_limits', () => {
    const draft = createEmptyDraft()
    const question = draft.groups[0]?.questions[0]
    if (!question || question.kind !== 'SINGLE_CHOICE')
      throw new Error('Expected a single-choice question')
    const draftWithPrompt = (prompt: typeof question.prompt) => ({
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt }],
        },
      ],
    })
    const documentWithText = (text: string) => ({
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text }],
        },
      ],
    })
    const sizeBoundaryDocument = documentWithText(
      'a'.repeat(
        LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES -
          new TextEncoder().encode(JSON.stringify(documentWithText('')))
            .byteLength
      )
    )
    const nodeBoundaryDocument = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        ...Array.from({ length: 4_999 }, () => ({
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: 'a' }],
        })),
        { type: 'paragraph' as const, content: [] },
      ],
    }

    expect(
      new TextEncoder().encode(JSON.stringify(sizeBoundaryDocument)).byteLength
    ).toBe(LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES)
    expect(
      learningDraftSchema.safeParse(draftWithPrompt(sizeBoundaryDocument))
        .success
    ).toBe(true)
    expect(
      learningDraftSchema.safeParse(draftWithPrompt(nodeBoundaryDocument))
        .success
    ).toBe(true)
  })

  it('should_accept_gap_prompts_at_backend_document_limits', () => {
    const draft = createEmptyDraft()
    const question = createEmptyGapsQuestion()
    const draftWithPrompt = (prompt: typeof question.prompt) => ({
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [{ ...question, prompt }],
        },
      ],
    })
    const documentWithText = (text: string) => ({
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text }],
        },
      ],
    })
    const sizeBoundaryDocument = documentWithText(
      'a'.repeat(
        LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES -
          new TextEncoder().encode(JSON.stringify(documentWithText('')))
            .byteLength
      )
    )
    const nodeBoundaryDocument = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        ...Array.from({ length: 4_999 }, () => ({
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: 'a' }],
        })),
        { type: 'paragraph' as const, content: [] },
      ],
    }

    expect(
      new TextEncoder().encode(JSON.stringify(sizeBoundaryDocument)).byteLength
    ).toBe(LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES)
    expect(
      learningDraftSchema.safeParse(draftWithPrompt(sizeBoundaryDocument))
        .success
    ).toBe(true)
    expect(
      learningDraftSchema.safeParse(draftWithPrompt(nodeBoundaryDocument))
        .success
    ).toBe(true)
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
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            questionId: 'text-1',
            kind: 'SINGLE_CHOICE',
            selectedOptionId: null,
            correctOptionId: 'option-1',
            isCorrect: false,
            earnedPoints: 0,
            maxPoints: 1,
            explanation: null,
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
        questions: [{ ...result.questions[0]!, questionId: 'unknown' }],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [...result.questions, result.questions[0]],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        content: {
          ...player,
          groups: [
            {
              ...player.groups[0]!,
              questions: [
                ...player.groups[0]!.questions,
                player.groups[0]!.questions[0]!,
              ],
            },
          ],
        },
      }).success
    ).toBe(false)
  })

  it('should_keep_multiple_choice_solutions_private_until_the_result', () => {
    const question = createEmptyMultipleChoiceQuestion()
    if (question.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected multiple choice question')
    const option = question.configuration.options[0]
    if (!option) throw new Error('Expected an option')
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
          questions: [
            {
              questionId: question.questionId,
              kind: 'MULTIPLE_CHOICE',
              prompt: documentFromText('Choose all correct answers'),
              options: question.configuration.options,
            },
          ],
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
                options: [],
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      playerContentSchema.safeParse({
        ...player,
        groups: [
          {
            ...player.groups[0]!,
            questions: [
              {
                ...player.groups[0]!.questions[0]!,
                options: [option, option],
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      playerContentSchema.safeParse({
        ...player,
        groups: [
          {
            ...player.groups[0]!,
            questions: [
              {
                ...player.groups[0]!.questions[0]!,
                options: Array.from({ length: 11 }, (_, index) => ({
                  ...option,
                  optionId: `option-${index}`,
                })),
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      playerContentSchema.safeParse({
        ...player,
        groups: [
          {
            ...player.groups[0]!,
            questions: [
              {
                ...player.groups[0]!.questions[0]!,
                solution: { correctOptionIds: [option.optionId] },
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
      score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
      questions: [
        {
          questionId: question.questionId,
          kind: 'MULTIPLE_CHOICE',
          selectedOptionIds: [option.optionId],
          correctOptionIds: [option.optionId],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    expect(learningResultSchema.safeParse(result).success).toBe(true)
    expect(
      learningResultSchema.safeParse({ ...result, questions: [] }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0]!,
            selectedOptionIds: ['unknown-option'],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0]!,
            correctOptionIds: ['unknown-option'],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0]!,
            selectedOptionIds: [option.optionId, option.optionId],
          },
        ],
      }).success
    ).toBe(false)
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

  it('should_require_a_unique_complete_multiple_choice_key_at_publication', () => {
    const draft = createEmptyDraft()
    const group = draft.groups[0]
    if (!group) throw new Error('Expected an initial group')
    const question = createEmptyMultipleChoiceQuestion()
    if (question.kind !== 'MULTIPLE_CHOICE')
      throw new Error('Expected multiple choice question')
    const options = question.configuration.options.map((option, index) => ({
      ...option,
      label: documentFromText(index === 0 ? 'Will go' : 'Goes'),
    }))
    const content = {
      ...draft,
      title: 'Test',
      groups: [
        {
          ...group,
          questions: [
            {
              ...question,
              prompt: documentFromText('Choose all correct answers'),
              configuration: { options },
              solution: {
                correctOptionIds: [options[0]?.optionId ?? 'missing'],
              },
            },
          ],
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
            questions: [
              {
                ...content.groups[0]!.questions[0]!,
                solution: { correctOptionIds: [] },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: choose at least one correct option.')
    expect(
      validatePublishableContent({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...content.groups[0]!.questions[0]!,
                configuration: {
                  options: options.map((option) => ({
                    ...option,
                    label: documentFromText('same'),
                  })),
                },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: option text must be unique.')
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
