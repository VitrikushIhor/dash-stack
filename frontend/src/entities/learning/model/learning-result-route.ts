import { ROUTES } from '@/shared/config'

export function buildLearningTestHref(
  testId: string | undefined,
  topicId?: string
): string | null {
  if (testId === undefined) return null

  if (topicId === undefined) return ROUTES.learningTest(testId)

  return ROUTES.learningTopicExercise(topicId, testId)
}

export function buildLearningTestResultHref(
  attemptId: string,
  testId: string,
  topicId?: string
): string {
  const query = new URLSearchParams({ testId })
  if (topicId !== undefined) query.set('topicId', topicId)
  return `${ROUTES.learningResult(attemptId)}?${query.toString()}`
}
