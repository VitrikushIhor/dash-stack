import type { LearningQuestion } from './learning-content'
import { QUESTION_KIND } from './learning-question-constants'

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  if (question.kind === QUESTION_KIND.TEXT) return question
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    return {
      ...question,
      configuration: {
        options: question.configuration.options.filter(
          (option) => option.optionId !== optionId
        ),
      },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.filter(
          (correctOptionId) => correctOptionId !== optionId
        ),
      },
    }
  }
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}
