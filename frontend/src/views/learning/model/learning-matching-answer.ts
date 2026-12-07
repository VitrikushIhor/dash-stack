import type { LearningAnswerValue } from './learning-text-answer'

type MatchingAnswerValues = Readonly<Record<string, string>>

export function readMatchingAnswerValues(
  answers: Readonly<Record<string, LearningAnswerValue>>,
  questionId: string
): MatchingAnswerValues {
  const answer = answers[questionId]
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer))
    return {}
  return Object.fromEntries(
    Object.entries(answer).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
}

export function updateMatchingAnswer(
  current: MatchingAnswerValues,
  leftId: string,
  selectedRightId: string | null
): MatchingAnswerValues {
  if (
    selectedRightId !== null &&
    Object.entries(current).some(
      ([currentLeftId, rightId]) =>
        currentLeftId !== leftId && rightId === selectedRightId
    )
  ) {
    return current
  }

  const next = { ...current }
  if (selectedRightId === null) delete next[leftId]
  else next[leftId] = selectedRightId
  return next
}

export function toMatchingAnswerPairs(
  leftIds: readonly string[],
  answer: MatchingAnswerValues
): Array<{ leftId: string; rightId: string }> {
  return leftIds.flatMap((leftId) => {
    const rightId = answer[leftId]
    return rightId === undefined ? [] : [{ leftId, rightId }]
  })
}
