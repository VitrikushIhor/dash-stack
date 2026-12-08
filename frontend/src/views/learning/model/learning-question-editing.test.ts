import { describe, expect, it } from 'vitest'
import type { LearningQuestion } from './learning-content'
import { removeLearningOption } from './learning-question-editing'

const question = {
  questionId: 'question-1',
  kind: 'SINGLE_CHOICE',
  prompt: { schemaVersion: 1, type: 'doc', content: [] },
  options: [
    {
      optionId: 'option-1',
      label: { schemaVersion: 1, type: 'doc', content: [] },
    },
    {
      optionId: 'option-2',
      label: { schemaVersion: 1, type: 'doc', content: [] },
    },
  ],
  solution: { correctOptionId: 'option-1' },
  explanation: { schemaVersion: 1, type: 'doc', content: [] },
} satisfies LearningQuestion

describe('removeLearningOption', () => {
  it('should_remove_an_option_from_multiple_choice_answers', () => {
    const multipleChoice: LearningQuestion = {
      questionId: 'multiple-question',
      kind: 'MULTIPLE_CHOICE',
      prompt: question.prompt,
      configuration: {
        options: question.options,
      },
      solution: { correctOptionIds: ['option-1', 'option-2'] },
      explanation: question.explanation,
    }

    expect(removeLearningOption(multipleChoice, 'option-1')).toEqual({
      ...multipleChoice,
      configuration: { options: [question.options[1]] },
      solution: { correctOptionIds: ['option-2'] },
    })
  })

  it('should_clear_the_correct_option_when_removing_that_option', () => {
    expect(removeLearningOption(question, 'option-1')).toEqual({
      ...question,
      options: [question.options[1]],
      solution: { correctOptionId: null },
    })
  })

  it('should_preserve_the_correct_option_when_removing_another_option', () => {
    expect(removeLearningOption(question, 'option-2')).toEqual({
      ...question,
      options: [question.options[0]],
      solution: question.solution,
    })
  })

  it('should_leave_gap_options_to_their_gap_editor', () => {
    const gapsQuestion: LearningQuestion = {
      questionId: 'gaps-question',
      kind: 'GAPS',
      prompt: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'gap', gapId: 'gap-1' }],
          },
        ],
      },
      configuration: {
        gaps: [
          {
            gapId: 'gap-1',
            mode: 'SELECT',
            options: [
              { optionId: 'option-1', label: question.prompt },
              { optionId: 'option-2', label: question.prompt },
            ],
          },
        ],
      },
      solution: {
        gaps: [{ gapId: 'gap-1', mode: 'SELECT', correctOptionId: 'option-1' }],
      },
      explanation: question.explanation,
    }

    expect(removeLearningOption(gapsQuestion, 'option-1')).toBe(gapsQuestion)
  })
})
