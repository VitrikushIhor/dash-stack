import { describe, expect, it } from 'vitest'
import {
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import {
  mixedGapsContent,
  mixedGapsResult,
} from './learning-gaps-test-fixtures'

describe('Learning GAPS player contract', () => {
  it('should_accept_mixed_gap_player_content_without_solution_data', () => {
    expect(playerContentSchema.safeParse(mixedGapsContent).success).toBe(true)
  })

  it('should_reject_gap_nodes_that_do_not_match_their_configuration', () => {
    const invalidContent = {
      ...mixedGapsContent,
      groups: [
        {
          ...mixedGapsContent.groups[0],
          questions: [
            {
              ...mixedGapsContent.groups[0].questions[0],
              prompt: {
                ...mixedGapsContent.groups[0].questions[0].prompt,
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'gap', gapId: 'unknown-gap' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    expect(playerContentSchema.safeParse(invalidContent).success).toBe(false)
  })

  it('should_validate_each_gap_result_against_the_opened_configuration', () => {
    expect(learningResultSchema.safeParse(mixedGapsResult).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...mixedGapsResult,
        questions: [
          {
            ...mixedGapsResult.questions[0],
            gaps: mixedGapsResult.questions[0].gaps.slice(0, 1),
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...mixedGapsResult,
        questions: [
          {
            ...mixedGapsResult.questions[0],
            gaps: [
              mixedGapsResult.questions[0].gaps[0],
              {
                ...mixedGapsResult.questions[0].gaps[1],
                selectedOptionId: 'unknown-option',
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...mixedGapsResult,
        questions: [
          {
            ...mixedGapsResult.questions[0],
            gaps: [
              {
                ...mixedGapsResult.questions[0].gaps[0],
                text: 'incorrect',
              },
              mixedGapsResult.questions[0].gaps[1],
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...mixedGapsResult,
        questions: [
          {
            ...mixedGapsResult.questions[0],
            gaps: [
              mixedGapsResult.questions[0].gaps[0],
              {
                ...mixedGapsResult.questions[0].gaps[1],
                selectedOptionId: 'option-1',
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })
})
