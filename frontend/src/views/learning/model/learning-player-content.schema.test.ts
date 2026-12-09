import { describe, expect, it } from 'vitest'
import {
  learningResultSchema,
  playerContentSchema,
} from './learning-content.schema'

const document = { schemaVersion: 1, type: 'doc', content: [] }

describe('Learning player content schema', () => {
  it('should_accept_multiple_choice_questions_without_exposing_solutions', () => {
    const content = {
      schemaVersion: 1,
      title: 'Test',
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

    expect(playerContentSchema.parse(content)).toEqual(content)

    const group = content.groups[0]
    const question = group?.questions[0]
    const option = question?.options[0]
    if (!group || !question || !option)
      throw new Error('Expected a multiple choice question and option')
    const duplicateOptions = {
      ...content,
      groups: [
        {
          ...group,
          questions: [{ ...question, options: [...question.options, option] }],
        },
      ],
    }
    expect(playerContentSchema.safeParse(duplicateOptions).success).toBe(false)
  })

  it('should_accept_multiple_choice_results_with_selected_and_correct_options', () => {
    const result = {
      attemptId: 'attempt-1',
      resultCapability: null,
      submittedAt: '2026-12-09T00:00:00.000Z',
      expiresAt: '2026-12-12T00:00:00.000Z',
      content: {
        schemaVersion: 1,
        title: 'Test',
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
      },
      score: { earnedPoints: 0, maxPoints: 1, percentage: 0 },
      questions: [
        {
          questionId: 'question-1',
          kind: 'MULTIPLE_CHOICE',
          selectedOptionIds: ['option-1'],
          correctOptionIds: ['option-1', 'option-2'],
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }

    expect(learningResultSchema.parse(result)).toEqual(result)

    const questionResult = result.questions[0]
    if (!questionResult) throw new Error('Expected a question result')
    const inconsistentResult = {
      ...result,
      questions: [
        { ...questionResult, selectedOptionIds: ['option-not-in-content'] },
      ],
    }
    expect(learningResultSchema.safeParse(inconsistentResult).success).toBe(
      false
    )
    const resultWithoutCorrectOption = {
      ...result,
      questions: [{ ...questionResult, correctOptionIds: [] }],
    }
    expect(
      learningResultSchema.safeParse(resultWithoutCorrectOption).success
    ).toBe(false)
  })
})
