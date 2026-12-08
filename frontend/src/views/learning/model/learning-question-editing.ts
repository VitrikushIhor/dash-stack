import type { LearningQuestion } from './learning-content'

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  if (
    question.kind === 'TEXT' ||
    question.kind === 'GAPS' ||
    question.kind === 'MATCHING'
  )
    return question
  if (question.kind === 'MULTIPLE_CHOICE') {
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
