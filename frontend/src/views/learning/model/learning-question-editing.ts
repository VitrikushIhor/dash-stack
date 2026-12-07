import type { LearningQuestion } from './learning-content'

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  if (question.kind === 'TEXT') return question
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}
