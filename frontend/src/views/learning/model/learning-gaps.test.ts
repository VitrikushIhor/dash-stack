import { describe, expect, it } from 'vitest'
import {
  applyGapPromptEdit,
  createEmptyDraft,
  createEmptyGapsQuestion,
  documentFromText,
  duplicateQuestion,
  gapIdsFromDocument,
  parseGapPrompt,
  renderGapPrompt,
  stripGapNodes,
} from './learning-content'
import {
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import { createSelectGapQuestion } from './learning-gaps.test-fixtures'
import { validatePublishableContent } from './validate-learning-publication'

describe('Learning GAPS content', () => {
  it('should_create_an_incomplete_gap_question_that_can_be_saved_as_a_draft', () => {
    const question = createEmptyGapsQuestion()
    const draft = {
      ...createEmptyDraft(),
      groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
    }

    expect(question.kind).toBe('GAPS')
    expect(learningDraftSchema.safeParse(draft).success).toBe(true)
    expect(validatePublishableContent(draft)).toContain(
      'Question 1: add at least one gap.'
    )
  })

  it('should_require_prompt_text_when_the_prompt_contains_only_gaps', () => {
    const draft = {
      ...createEmptyDraft(),
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [createSelectGapQuestion()],
        },
      ],
    }

    expect(validatePublishableContent(draft)).toContain(
      'Question 1: enter a prompt.'
    )
  })

  it('should_allow_gap_nodes_inside_paragraphs_in_list_items', () => {
    const question = createSelectGapQuestion()
    const draft = {
      ...createEmptyDraft(),
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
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
                              { type: 'gap', gapId: 'gap-1' },
                              { type: 'text', text: ' call.' },
                            ],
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

    expect(learningDraftSchema.safeParse(draft).success).toBe(true)
  })

  it('should_reject_empty_list_blocks_in_gap_prompts', () => {
    const question = createEmptyGapsQuestion()
    const draft = {
      ...createEmptyDraft(),
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [
            {
              ...question,
              prompt: {
                schemaVersion: 1,
                type: 'doc',
                content: [{ type: 'bulletList', content: [] }],
              },
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(false)
  })

  it('should_exclude_gap_metadata_from_visible_prompt_character_limits', () => {
    const question = {
      ...createSelectGapQuestion(),
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [
              { type: 'text' as const, text: 'a'.repeat(10_000) },
              { type: 'gap' as const, gapId: 'gap-1' },
            ],
          },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      title: 'Gaps',
      groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
    }

    expect(validatePublishableContent(draft)).not.toContain(
      'Question 1: prompt must be 10000 characters or fewer.'
    )
  })

  it('should_keep_gap_ids_attached_to_inline_prompt_nodes_when_rendered_and_edited', () => {
    const question = createEmptyGapsQuestion()
    const withPrompt = {
      ...question,
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [
              { type: 'text' as const, text: 'I ' },
              { type: 'gap' as const, gapId: 'gap-1' },
              { type: 'text' as const, text: ' call.' },
            ],
          },
        ],
      },
      configuration: {
        gaps: [{ gapId: 'gap-1', mode: 'TEXT' as const }],
      },
      solution: {
        gaps: [
          { gapId: 'gap-1', mode: 'TEXT' as const, acceptedAnswers: ['will'] },
        ],
      },
    }

    const editable = renderGapPrompt(withPrompt.prompt)
    expect(editable).toBe('I [Gap 1] call.')
    const edited = parseGapPrompt('I [Gap 1] will call.', withPrompt.prompt)
    expect(gapIdsFromDocument(edited)).toEqual(['gap-1'])
    expect(edited.content[0]?.content).toEqual([
      { type: 'text', text: 'I ' },
      { type: 'gap', gapId: 'gap-1' },
      { type: 'text', text: ' will call.' },
    ])
  })

  it('should_round_trip_gap_prompts_inside_bullet_list_items', () => {
    const prompt = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'bulletList' as const,
          content: [
            {
              type: 'listItem' as const,
              content: [
                {
                  type: 'paragraph' as const,
                  content: [
                    { type: 'text' as const, text: 'I ' },
                    { type: 'gap' as const, gapId: 'gap-1' },
                    { type: 'text' as const, text: ' call.' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }

    const rendered = renderGapPrompt(prompt)
    expect(rendered).toBe('- I [Gap 1] call.')
    expect(parseGapPrompt(rendered, prompt)).toEqual(prompt)
  })

  it('should_preserve_list_markers_when_converting_a_gap_prompt_to_plain_text', () => {
    const prompt = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'bulletList' as const,
          content: [
            {
              type: 'listItem' as const,
              content: [
                {
                  type: 'paragraph' as const,
                  content: [
                    { type: 'text' as const, text: 'I ' },
                    { type: 'gap' as const, gapId: 'gap-1' },
                    { type: 'text' as const, text: ' call.' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }

    expect(stripGapNodes(prompt)).toEqual({
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '- I ' },
            { type: 'text', text: ' call.' },
          ],
        },
      ],
    })
  })

  it('should_remap_gap_and_select_option_ids_when_a_question_is_duplicated', () => {
    const question = createSelectGapQuestion()

    const duplicated = duplicateQuestion(question)
    expect(duplicated.kind).toBe('GAPS')
    if (duplicated.kind !== 'GAPS') throw new Error('Expected GAPS duplicate')
    const duplicateGapId = duplicated.configuration.gaps[0]?.gapId
    const duplicateOptionIds =
      duplicated.configuration.gaps[0]?.mode === 'SELECT'
        ? duplicated.configuration.gaps[0].options.map(
            ({ optionId }) => optionId
          )
        : []
    expect(duplicated.questionId).not.toBe(question.questionId)
    expect(duplicateGapId).not.toBe('gap-1')
    expect(gapIdsFromDocument(duplicated.prompt)).toEqual([duplicateGapId])
    expect(duplicateOptionIds).not.toEqual(['option-1', 'option-2'])
    expect(duplicated.solution.gaps[0]).toMatchObject({
      gapId: duplicateGapId,
      mode: 'SELECT',
      correctOptionId: duplicateOptionIds[1],
    })
  })

  it('should_reject_gap_nodes_without_matching_unique_definitions_and_solutions', () => {
    const question = createEmptyGapsQuestion()
    const invalid = {
      ...question,
      prompt: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'gap', gapId: 'gap-1' },
              { type: 'gap', gapId: 'gap-1' },
            ],
          },
        ],
      },
      configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
      solution: {
        gaps: [{ gapId: 'gap-1', mode: 'SELECT', correctOptionId: null }],
      },
    }

    expect(
      learningDraftSchema.safeParse({
        ...createEmptyDraft(),
        groups: [{ ...createEmptyDraft().groups[0]!, questions: [invalid] }],
      }).success
    ).toBe(false)
  })

  it('should_validate_a_mixed_gaps_player_contract_and_matching_result', () => {
    const question = {
      ...createEmptyGapsQuestion(),
      questionId: 'question-mixed',
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [
              { type: 'text' as const, text: 'I ' },
              { type: 'gap' as const, gapId: 'gap-text' },
              { type: 'text' as const, text: ' it if I ' },
              { type: 'gap' as const, gapId: 'gap-select' },
              { type: 'text' as const, text: ' time.' },
            ],
          },
        ],
      },
      configuration: {
        gaps: [
          { gapId: 'gap-text', mode: 'TEXT' as const },
          {
            gapId: 'gap-select',
            mode: 'SELECT' as const,
            options: [
              { optionId: 'option-will', label: documentFromText('have') },
              { optionId: 'option-would', label: documentFromText('had') },
            ],
          },
        ],
      },
      solution: {
        gaps: [
          {
            gapId: 'gap-text',
            mode: 'TEXT' as const,
            acceptedAnswers: ['would take'],
          },
          {
            gapId: 'gap-select',
            mode: 'SELECT' as const,
            correctOptionId: 'option-would',
          },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      title: 'Mixed gaps',
      groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
    }
    const playerQuestion = {
      questionId: question.questionId,
      kind: 'GAPS' as const,
      prompt: question.prompt,
      configuration: question.configuration,
    }
    const content = {
      schemaVersion: 1 as const,
      title: 'Mixed gaps',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: documentFromText(''),
          material: documentFromText(''),
          questions: [playerQuestion],
        },
      ],
    }
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      content,
      score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
      questions: [
        {
          questionId: question.questionId,
          kind: 'GAPS' as const,
          gaps: [
            {
              gapId: 'gap-text',
              mode: 'TEXT' as const,
              text: 'would take',
              acceptedAnswers: ['would take'],
              isCorrect: true,
              earnedPoints: 1 as const,
              maxPoints: 1 as const,
            },
            {
              gapId: 'gap-select',
              mode: 'SELECT' as const,
              selectedOptionId: 'option-would',
              correctOptionId: 'option-would',
              isCorrect: true,
              earnedPoints: 1 as const,
              maxPoints: 1 as const,
            },
          ],
          earnedPoints: 2,
          maxPoints: 2,
          explanation: null,
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(true)
    expect(validatePublishableContent(draft)).toEqual([])
    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(JSON.stringify(content)).not.toContain('would take')
    expect(learningResultSchema.safeParse(result).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0],
            gaps: [result.questions[0]!.gaps[0]],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [{ ...result.questions[0]!, earnedPoints: 1 }],
      }).success
    ).toBe(false)
    const gapsResult = result.questions[0]
    if (!gapsResult) throw new Error('Expected GAPS result fixture')
    expect(
      learningResultSchema.safeParse({
        ...result,
        score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
        questions: [
          {
            ...gapsResult,
            earnedPoints: 1,
            gaps: [
              { ...gapsResult.gaps[0]!, earnedPoints: 0, isCorrect: true },
              gapsResult.gaps[1]!,
            ],
          },
        ],
      }).success
    ).toBe(false)
  })

  it('should_reject_duplicate_gap_solutions_even_when_each_gap_id_is_present', () => {
    const question = {
      ...createEmptyGapsQuestion(),
      prompt: {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [
          {
            type: 'paragraph' as const,
            content: [
              { type: 'gap' as const, gapId: 'gap-1' },
              { type: 'gap' as const, gapId: 'gap-2' },
            ],
          },
        ],
      },
      configuration: {
        gaps: [
          { gapId: 'gap-1', mode: 'TEXT' as const },
          { gapId: 'gap-2', mode: 'TEXT' as const },
        ],
      },
      solution: {
        gaps: [
          { gapId: 'gap-1', mode: 'TEXT' as const, acceptedAnswers: ['a'] },
          { gapId: 'gap-1', mode: 'TEXT' as const, acceptedAnswers: ['b'] },
        ],
      },
    }

    expect(
      learningDraftSchema.safeParse({
        ...createEmptyDraft(),
        groups: [{ ...createEmptyDraft().groups[0]!, questions: [question] }],
      }).success
    ).toBe(false)
  })

  it('should_keep_a_repeated_marker_as_text_when_its_gap_is_already_placed', () => {
    const empty = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [],
    }
    const prompt = parseGapPrompt('I [Gap 1] call.', empty, 'gap-1')

    const edited = parseGapPrompt('I [Gap 1] call [Gap 1].', prompt)

    expect(gapIdsFromDocument(edited)).toEqual(['gap-1'])
    expect(renderGapPrompt(edited)).toBe('I [Gap 1] call [Gap 1].')
    expect(edited.content[0]?.content.at(-1)).toEqual({
      type: 'text',
      text: ' call [Gap 1].',
    })
  })

  describe('applyGapPromptEdit', () => {
    it('should_remove_the_whole_marker_when_an_edit_deletes_part_of_it', () => {
      expect(
        applyGapPromptEdit('I [Gap 1] x [Gap 2]', 'I [Gap 1 x [Gap 2]', 8)
      ).toEqual({ value: 'I  x [Gap 2]', cursor: 2 })
    })

    it('should_replace_the_whole_marker_when_text_is_typed_inside_it', () => {
      expect(applyGapPromptEdit('[Gap 1] x', '[Gap 1z] x', 7)).toEqual({
        value: 'z x',
        cursor: 1,
      })
    })

    it('should_keep_text_typed_right_before_a_marker', () => {
      expect(applyGapPromptEdit('a[Gap 1]', 'a[[Gap 1]', 2)).toEqual({
        value: 'a[[Gap 1]',
        cursor: 2,
      })
    })

    it('should_keep_the_remaining_gap_settings_when_a_marker_is_broken', () => {
      const empty = {
        schemaVersion: 1 as const,
        type: 'doc' as const,
        content: [],
      }
      const first = parseGapPrompt('[Gap 1] x', empty, 'gap-1')
      const both = parseGapPrompt('[Gap 1] x [Gap 2]', first, 'gap-2')
      const edit = applyGapPromptEdit(
        renderGapPrompt(both),
        '[Gap 1 x [Gap 2]',
        6
      )

      const edited = parseGapPrompt(edit.value, both)

      expect(gapIdsFromDocument(edited)).toEqual(['gap-2'])
      expect(renderGapPrompt(edited)).toBe(' x [Gap 1]')
    })
  })
})
