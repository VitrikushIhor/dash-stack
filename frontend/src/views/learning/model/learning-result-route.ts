export function buildLearningTestResultHref(
  attemptId: string,
  testId: string,
  topicId?: string
): string {
  const query = new URLSearchParams({ testId })
  if (topicId !== undefined) query.set('topicId', topicId)
  return `/learning/results/${encodeURIComponent(attemptId)}?${query.toString()}`
}
