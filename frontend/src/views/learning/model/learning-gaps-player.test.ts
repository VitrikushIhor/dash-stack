import { describe, expect, it } from 'vitest'
import {
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'

const document = { schemaVersion: 1, type: 'doc', content: [] } as const
const gapsContent = {
  schemaVersion: 1,
  title: 'Gaps exercise',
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
          kind: 'GAPS',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'We ' },
                  { type: 'gap', gapId: 'gap-text' },
                  { type: 'text', text: ' then ' },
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
                  { optionId: 'option-1', label: document },
                  { optionId: 'option-2', label: document },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
} as const

const gapsResult = {
  attemptId: 'attempt-1',
  resultCapability: null,
  submittedAt: '2026-12-07T10:00:00.000Z',
  expiresAt: '2026-12-10T10:00:00.000Z',
  content: gapsContent,
  score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'GAPS',
      gaps: [
        {
          gapId: 'gap-text',
          mode: 'TEXT',
          text: 'worked',
          acceptedAnswers: ['worked'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          gapId: 'gap-select',
          mode: 'SELECT',
          selectedOptionId: null,
          correctOptionId: 'option-1',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
      earnedPoints: 1,
      maxPoints: 2,
      explanation: null,
    },
  ],
} as const

describe('Learning GAPS player contract', () => {
  it('should_accept_mixed_gap_player_content_without_solution_data', () => {
    expect(playerContentSchema.safeParse(gapsContent).success).toBe(true)
  })

  it('should_reject_gap_nodes_that_do_not_match_their_configuration', () => {
    const invalidContent = {
      ...gapsContent,
      groups: [
        {
          ...gapsContent.groups[0],
          questions: [
            {
              ...gapsContent.groups[0].questions[0],
              prompt: {
                ...gapsContent.groups[0].questions[0].prompt,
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
    expect(learningResultSchema.safeParse(gapsResult).success).toBe(true)
    expect(
      learningResultSchema.safeParse({
        ...gapsResult,
        questions: [
          {
            ...gapsResult.questions[0],
            gaps: gapsResult.questions[0].gaps.slice(0, 1),
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...gapsResult,
        questions: [
          {
            ...gapsResult.questions[0],
            gaps: [
              gapsResult.questions[0].gaps[0],
              {
                ...gapsResult.questions[0].gaps[1],
                selectedOptionId: 'unknown-option',
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...gapsResult,
        questions: [
          {
            ...gapsResult.questions[0],
            gaps: [
              {
                ...gapsResult.questions[0].gaps[0],
                text: 'incorrect',
              },
              gapsResult.questions[0].gaps[1],
            ],
          },
        ],
      }).success
    ).toBe(false)
    expect(
      learningResultSchema.safeParse({
        ...gapsResult,
        questions: [
          {
            ...gapsResult.questions[0],
            gaps: [
              gapsResult.questions[0].gaps[0],
              {
                ...gapsResult.questions[0].gaps[1],
                selectedOptionId: 'option-1',
              },
            ],
          },
        ],
      }).success
    ).toBe(false)
  })
})
