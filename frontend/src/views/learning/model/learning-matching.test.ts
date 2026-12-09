import { describe, expect, it } from 'vitest'
import {
  type LearningQuestion,
  createEmptyDraft,
  createEmptyMatchingQuestion,
  documentFromText,
  duplicateQuestion,
} from './learning-content'
import {
  learningDraftSchema,
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import {
  createMatchingPlaceholderValue,
  shuffleMatchingElementsForOpening,
} from './learning-matching-options'
import { validatePublishableContent } from './validate-learning-publication'

const emptyDocument = documentFromText('')

function matchingQuestion(): Extract<LearningQuestion, { kind: 'MATCHING' }> {
  const question = createEmptyMatchingQuestion()
  return {
    ...question,
    questionId: 'question-matching',
    prompt: emptyDocument,
    configuration: {
      left: [
        { elementId: 'left-cat', label: documentFromText('cat') },
        { elementId: 'left-dog', label: documentFromText('dog') },
      ],
      right: [
        { elementId: 'right-cat', label: documentFromText('кіт') },
        { elementId: 'right-dog', label: documentFromText('собака') },
      ],
    },
    solution: { pairs: [] },
    explanation: emptyDocument,
  }
}

function playerContent() {
  const question = matchingQuestion()
  return {
    schemaVersion: 1,
    title: 'Match the words',
    description: '',
    groups: [
      {
        groupId: 'group-1',
        title: '',
        instruction: emptyDocument,
        material: emptyDocument,
        questions: [
          {
            questionId: question.questionId,
            kind: question.kind,
            prompt: question.prompt,
            configuration: question.configuration,
          },
        ],
      },
    ],
  }
}

describe('Learning MATCHING content', () => {
  it('should_create_a_placeholder_value_that_cannot_match_an_element_id', () => {
    expect(
      createMatchingPlaceholderValue(
        ['__unanswered__', '___unanswered__'],
        '__unanswered__'
      )
    ).toBe('____unanswered__')
  })

  it('should_shuffle_only_the_right_side_stably_for_an_opening', () => {
    const right = ['right-one', 'right-two', 'right-three', 'right-four'].map(
      (elementId) => ({ elementId })
    )
    const shuffled = shuffleMatchingElementsForOpening(
      right,
      'opening-1',
      'question-matching'
    )

    expect(shuffled).not.toEqual(right)
    expect(shuffled.map(({ elementId }) => elementId).sort()).toEqual(
      right.map(({ elementId }) => elementId).sort()
    )
    expect(
      shuffleMatchingElementsForOpening(right, 'opening-1', 'question-matching')
    ).toEqual(shuffled)
    expect(
      shuffleMatchingElementsForOpening(right, 'opening-2', 'question-matching')
    ).not.toEqual(shuffled)
  })

  it('should_allow_incomplete_one_to_one_pair_assignments_in_a_draft', () => {
    const question = matchingQuestion()
    const draft = {
      ...createEmptyDraft(),
      title: 'Match the words',
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [question],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(true)
  })

  it('should_accept_only_inline_text_marks_on_matching_labels', () => {
    const question = matchingQuestion()
    const markedQuestion = {
      ...question,
      configuration: {
        ...question.configuration,
        left: [
          {
            ...question.configuration.left[0]!,
            label: {
              schemaVersion: 1,
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: 'bold italic underline',
                      marks: [
                        { type: 'bold' },
                        { type: 'italic' },
                        { type: 'underline' },
                      ],
                    },
                  ],
                },
              ],
            },
          },
          question.configuration.left[1]!,
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [markedQuestion],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(true)
    expect(
      learningDraftSchema.safeParse({
        ...draft,
        groups: [
          {
            ...draft.groups[0]!,
            questions: [
              {
                ...markedQuestion,
                configuration: {
                  ...markedQuestion.configuration,
                  left: [
                    {
                      ...markedQuestion.configuration.left[0]!,
                      label: {
                        ...markedQuestion.configuration.left[0]!.label,
                        content: [
                          {
                            type: 'paragraph',
                            content: [
                              {
                                type: 'text',
                                text: 'linked',
                                marks: [
                                  { type: 'link', href: 'https://example.com' },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    },
                    markedQuestion.configuration.left[1]!,
                  ],
                },
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })

  it('should_reject_unknown_or_reused_matching_ids_in_a_draft', () => {
    const invalidQuestion = {
      ...matchingQuestion(),
      solution: {
        pairs: [
          { leftId: 'left-cat', rightId: 'right-cat' },
          { leftId: 'left-dog', rightId: 'right-cat' },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [invalidQuestion],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(false)
  })

  it('should_reject_matching_ids_shared_between_sides', () => {
    const question = matchingQuestion()
    const overlappingQuestion = {
      ...question,
      configuration: {
        ...question.configuration,
        right: question.configuration.right.map((element, index) =>
          index === 0 ? { ...element, elementId: 'left-cat' } : element
        ),
      },
      solution: {
        pairs: [
          { leftId: 'left-cat', rightId: 'left-cat' },
          { leftId: 'left-dog', rightId: 'right-dog' },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      title: 'Match the words',
      groups: [
        {
          ...createEmptyDraft().groups[0]!,
          questions: [overlappingQuestion],
        },
      ],
    }
    const player = playerContent()
    const overlappingPlayer = {
      ...player,
      groups: [
        {
          ...player.groups[0]!,
          questions: [
            {
              ...player.groups[0]!.questions[0]!,
              configuration: overlappingQuestion.configuration,
            },
          ],
        },
      ],
    }

    expect(learningDraftSchema.safeParse(draft).success).toBe(false)
    expect(playerContentSchema.safeParse(overlappingPlayer).success).toBe(false)
    expect(validatePublishableContent(draft)).toContain(
      'Question 1: matching item IDs must be unique across both sides.'
    )
  })

  it('should_expose_independent_matching_sides_without_a_pairing_key', () => {
    const content = playerContent()

    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(JSON.stringify(content)).not.toContain('solution')
    expect(
      playerContentSchema.safeParse({
        ...content,
        groups: [
          {
            ...content.groups[0]!,
            questions: [
              {
                ...content.groups[0]!.questions[0]!,
                solution: {
                  pairs: [{ leftId: 'left-cat', rightId: 'right-cat' }],
                },
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })

  it('should_require_labeled_equal_sides_and_a_complete_bijection_for_publication', () => {
    const question = matchingQuestion()
    const publishableQuestion = {
      ...question,
      solution: {
        pairs: [
          { leftId: 'left-cat', rightId: 'right-cat' },
          { leftId: 'left-dog', rightId: 'right-dog' },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      title: 'Match the words',
      groups: [
        { ...createEmptyDraft().groups[0]!, questions: [publishableQuestion] },
      ],
    }

    expect(validatePublishableContent(draft)).toEqual([])
    expect(
      validatePublishableContent({
        ...draft,
        groups: [
          {
            ...draft.groups[0]!,
            questions: [
              {
                ...publishableQuestion,
                configuration: {
                  ...publishableQuestion.configuration,
                  left: publishableQuestion.configuration.left.map(
                    (element) => ({
                      ...element,
                      label: emptyDocument,
                    })
                  ),
                },
              },
            ],
          },
        ],
      })
    ).toContain('Question 1: every left item needs text.')
    expect(
      validatePublishableContent({
        ...draft,
        groups: [
          {
            ...draft.groups[0]!,
            questions: [{ ...publishableQuestion, solution: { pairs: [] } }],
          },
        ],
      })
    ).toContain('Question 1: assign each left item to one unique right item.')
  })

  it('should_reject_duplicate_visible_labels_and_overlong_matching_labels', () => {
    const question = matchingQuestion()
    const publishableQuestion = {
      ...question,
      solution: {
        pairs: [
          { leftId: 'left-cat', rightId: 'right-cat' },
          { leftId: 'left-dog', rightId: 'right-dog' },
        ],
      },
    }
    const draft = {
      ...createEmptyDraft(),
      title: 'Match the words',
      groups: [
        { ...createEmptyDraft().groups[0]!, questions: [publishableQuestion] },
      ],
    }
    const duplicateLabelDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...publishableQuestion,
              configuration: {
                ...publishableQuestion.configuration,
                left: [
                  publishableQuestion.configuration.left[0]!,
                  {
                    ...publishableQuestion.configuration.left[1]!,
                    label: documentFromText(' cat '),
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    const overlongLabelDraft = {
      ...draft,
      groups: [
        {
          ...draft.groups[0]!,
          questions: [
            {
              ...publishableQuestion,
              configuration: {
                ...publishableQuestion.configuration,
                right: [
                  publishableQuestion.configuration.right[0]!,
                  {
                    ...publishableQuestion.configuration.right[1]!,
                    label: documentFromText('x'.repeat(1_001)),
                  },
                ],
              },
            },
          ],
        },
      ],
    }

    expect(validatePublishableContent(duplicateLabelDraft)).toContain(
      'Question 1: left item text must be unique.'
    )
    expect(validatePublishableContent(overlongLabelDraft)).toContain(
      'Question 1: each right item must be 1000 characters or fewer.'
    )
  })

  it('should_remap_both_matching_sides_and_pair_references_when_duplicated', () => {
    const question = {
      ...matchingQuestion(),
      solution: {
        pairs: [
          { leftId: 'left-cat', rightId: 'right-dog' },
          { leftId: 'left-dog', rightId: 'right-cat' },
        ],
      },
    }
    const duplicate = duplicateQuestion(question)
    if (duplicate.kind !== 'MATCHING')
      throw new Error('Expected matching duplicate')
    const duplicatedLeftIds = duplicate.configuration.left.map(
      ({ elementId }) => elementId
    )
    const duplicatedRightIds = duplicate.configuration.right.map(
      ({ elementId }) => elementId
    )

    expect(duplicate.questionId).not.toBe(question.questionId)
    expect(duplicatedLeftIds).not.toEqual(['left-cat', 'left-dog'])
    expect(duplicatedRightIds).not.toEqual(['right-cat', 'right-dog'])
    expect(duplicate.solution.pairs).toEqual([
      { leftId: duplicatedLeftIds[0], rightId: duplicatedRightIds[1] },
      { leftId: duplicatedLeftIds[1], rightId: duplicatedRightIds[0] },
    ])
  })

  it('should_validate_matching_results_by_left_id_and_keep_unanswered_units', () => {
    const content = playerContent()
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      content,
      score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
      questions: [
        {
          questionId: 'question-matching',
          kind: 'MATCHING',
          pairs: [
            {
              leftId: 'left-dog',
              selectedRightId: null,
              correctRightId: 'right-dog',
              isCorrect: false,
              earnedPoints: 0,
              maxPoints: 1,
            },
            {
              leftId: 'left-cat',
              selectedRightId: 'right-cat',
              correctRightId: 'right-cat',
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

    expect(learningResultSchema.safeParse(result).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...result,
        questions: [
          {
            ...result.questions[0]!,
            pairs: [
              ...result.questions[0]!.pairs,
              { ...result.questions[0]!.pairs[1]!, leftId: 'left-dog' },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })
})
