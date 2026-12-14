'use client'

import { ROUTES } from '@/shared/config'
import { buildLearningTestHref } from '@/entities/learning'
import {
  LearningResultContent,
  LearningResultSkeleton,
  useLearningResult,
} from '@/features/learning/view-result'
import { LearningAuthGate } from '@/widgets/learning/page-shell'

export function LearningResultPage({
  attemptId,
  testId,
  topicId,
}: {
  attemptId: string
  testId?: string
  topicId?: string
}) {
  const resultState = useLearningResult(attemptId)
  const testHref = buildLearningTestHref(testId, topicId)
  const topicHref = topicId === undefined ? null : ROUTES.learningTopic(topicId)

  return (
    <LearningAuthGate
      authState={resultState.authState}
      onRetry={resultState.retrySession}
      loading={<LearningResultSkeleton />}
      signInTitle='Sign in to view this result'
      signInDescription='Results on this route belong to the signed-in learner.'
    >
      <LearningResultContent
        result={resultState.result}
        isLoading={resultState.isLoading}
        isUnavailable={resultState.isUnavailable}
        expired={resultState.expired}
        error={resultState.error}
        retry={resultState.retry}
        testHref={testHref}
        topicHref={topicHref}
      />
    </LearningAuthGate>
  )
}
