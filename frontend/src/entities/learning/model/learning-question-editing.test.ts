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

  it('should_clear_only_the_removed_multiple_choice_key_and_keep_other_correct_options', () => {
    const multipleChoice: LearningQuestion = {
      questionId: 'question-multiple',
      kind: 'MULTIPLE_CHOICE',
      prompt: { schemaVersion: 1, type: 'doc', content: [] },
      configuration: {
        options: [
          ...question.options,
          {
            optionId: 'option-3',
            label: { schemaVersion: 1, type: 'doc', content: [] },
          },
        ],
      },
      solution: { correctOptionIds: ['option-1', 'option-3'] },
      explanation: { schemaVersion: 1, type: 'doc', content: [] },
    }
    expect(removeLearningOption(multipleChoice, 'option-1')).toMatchObject({
      configuration: {
        options: expect.arrayContaining([
          expect.objectContaining({ optionId: 'option-2' }),
          expect.objectContaining({ optionId: 'option-3' }),
        ]),
      },
      solution: { correctOptionIds: ['option-3'] },
    })
  })
})
