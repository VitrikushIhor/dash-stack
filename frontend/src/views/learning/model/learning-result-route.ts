export function buildLearningTestHref(
  testId: string | undefined,
  topicId?: string
): string | null {
  if (testId === undefined) return null

  const encodedTestId = encodeURIComponent(testId)
  if (topicId === undefined) return `/learning/tests/${encodedTestId}`

  return `/learning/topics/${encodeURIComponent(topicId)}/exercises/${encodedTestId}`
}

export function buildLearningTestResultHref(
  attemptId: string,
  testId: string,
  topicId?: string
): string {
  const query = new URLSearchParams({ testId })
  if (topicId !== undefined) query.set('topicId', topicId)
  return `/learning/results/${encodeURIComponent(attemptId)}?${query.toString()}`
}
