import { describe, expect, it } from 'vitest'
import {
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'

const document = (text: string) => ({
  schemaVersion: 1,
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

const matchingQuestion = {
  questionId: 'question-1',
  kind: 'MATCHING',
  prompt: document('Match each term'),
  configuration: {
    left: [
      { elementId: 'left-1', label: document('One') },
      { elementId: 'left-2', label: document('Two') },
    ],
    right: [
      { elementId: 'right-1', label: document('First') },
      { elementId: 'right-2', label: document('Second') },
    ],
  },
}

const content = {
  schemaVersion: 1,
  title: 'Matching test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: '',
      instruction: { schemaVersion: 1, type: 'doc', content: [] },
      material: { schemaVersion: 1, type: 'doc', content: [] },
      questions: [matchingQuestion],
    },
  ],
}

const matchingResult = {
  attemptId: 'attempt-1',
  resultCapability: 'capability-1',
  submittedAt: '2026-12-07T10:00:00.000Z',
  expiresAt: '2026-12-10T10:00:00.000Z',
  content,
  score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'MATCHING',
      pairs: [
        {
          leftId: 'left-1',
          selectedRightId: 'right-1',
          correctRightId: 'right-1',
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          leftId: 'left-2',
          selectedRightId: null,
          correctRightId: 'right-2',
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
}

describe('Learning MATCHING player contract', () => {
  it('should_accept_solution_free_matching_content', () => {
    expect(playerContentSchema.safeParse(content).success).toBe(true)
    expect(
      playerContentSchema.safeParse({
        ...content,
        groups: [
          {
            ...content.groups[0],
            questions: [{ ...matchingQuestion, solution: { pairs: [] } }],
          },
        ],
      }).success
    ).toBe(false)
  })

  it('should_accept_consistent_pair_results', () => {
    expect(learningResultSchema.safeParse(matchingResult).success).toBe(true)
  })

  it('should_reject_reused_pair_ids_and_inconsistent_score_totals', () => {
    const reusedRight = structuredClone(matchingResult)
    reusedRight.questions[0]!.pairs[1]!.selectedRightId = 'right-1'
    expect(learningResultSchema.safeParse(reusedRight).success).toBe(false)

    const incorrectTotal = structuredClone(matchingResult)
    incorrectTotal.questions[0]!.earnedPoints = 2
    expect(learningResultSchema.safeParse(incorrectTotal).success).toBe(false)

    const incorrectScoreSummary = structuredClone(matchingResult)
    incorrectScoreSummary.score.percentage = 100
    expect(learningResultSchema.safeParse(incorrectScoreSummary).success).toBe(
      false
    )
  })
})
