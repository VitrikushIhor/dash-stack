import { describe, expect, it } from 'vitest'
import {
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'
import {
  createMatchingResult,
  matchingPlayerContent,
  matchingQuestion,
} from './learning-matching-test-fixtures'

const content = matchingPlayerContent
const matchingResult = createMatchingResult({
  attemptId: 'attempt-1',
  resultCapability: 'capability-1',
  submittedAt: '2026-12-07T10:00:00.000Z',
  expiresAt: '2026-12-10T10:00:00.000Z',
})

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
