import type { LearningQuestion } from './learning-content'

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}
