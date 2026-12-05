import type { LearningQuestion } from './learning-content'

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  if (question.kind === 'TEXT') return question
  if (question.kind === 'GAPS') {
    const gap = question.configuration.gaps.find(
      (candidate): candidate is Extract<typeof candidate, { mode: 'SELECT' }> =>
        candidate.mode === 'SELECT' &&
        candidate.options.some((option) => option.optionId === optionId)
    )
    if (gap?.mode !== 'SELECT') return question
    return {
      ...question,
      configuration: {
        gaps: question.configuration.gaps.map((candidate) =>
          candidate.gapId === gap.gapId && candidate.mode === 'SELECT'
            ? {
                ...candidate,
                options: candidate.options.filter(
                  (option) => option.optionId !== optionId
                ),
              }
            : candidate
        ),
      },
      solution: {
        gaps: question.solution.gaps.map((solution) =>
          solution.gapId === gap.gapId &&
          solution.mode === 'SELECT' &&
          solution.correctOptionId === optionId
            ? { ...solution, correctOptionId: null }
            : solution
        ),
      },
    }
  }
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
  if (question.kind === 'MATCHING') return question
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}

export function removeMatchingElement(
  question: Extract<LearningQuestion, { kind: 'MATCHING' }>,
  side: 'left' | 'right',
  elementId: string
): Extract<LearningQuestion, { kind: 'MATCHING' }> {
  return {
    ...question,
    configuration: {
      left:
        side === 'left'
          ? question.configuration.left.filter(
              (element) => element.elementId !== elementId
            )
          : question.configuration.left,
      right:
        side === 'right'
          ? question.configuration.right.filter(
              (element) => element.elementId !== elementId
            )
          : question.configuration.right,
    },
    solution: {
      pairs: question.solution.pairs.filter((pair) =>
        side === 'left' ? pair.leftId !== elementId : pair.rightId !== elementId
      ),
    },
  }
}
