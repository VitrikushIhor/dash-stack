'use client'

import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { buildLearningTestHref } from '../model/learning-result-route'
import { useLearningResult } from '../model/use-learning-result'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTestResult } from './learning-test-result'
import { LearningResultSkeleton } from './skeletons/learning-result-skeleton'

interface LearningResultActionsProps {
  testHref: string | null
  topicHref: string | null
  testLabel: string
}

function LearningResultActions({
  testHref,
  topicHref,
  testLabel,
}: LearningResultActionsProps) {
  return (
    <>
      {testHref && (
        <Button asChild variant='outline'>
          <Link prefetch={false} href={testHref}>
            {testLabel}
          </Link>
        </Button>
      )}
      {topicHref && (
        <Button asChild variant='outline'>
          <Link prefetch={false} href={topicHref}>
            Back to topic
          </Link>
        </Button>
      )}
    </>
  )
}

function unavailableMessage(expired: boolean, error: unknown): string {
  if (expired)
    return 'Authenticated results are available for three days after submission, subject to current access.'
  if (error instanceof Error) return error.message
  return 'The result could not be loaded.'
}

function UnavailableLearningResult({
  expired,
  error,
  retry,
  testHref,
  topicHref,
}: {
  expired: boolean
  error: unknown
  retry: () => void
  testHref: string | null
  topicHref: string | null
}) {
  return (
    <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
      <ErrorFallback
        title={expired ? 'This result has expired' : 'Result unavailable'}
        message={unavailableMessage(expired, error)}
        reset={expired ? undefined : retry}
      />
      <LearningResultActions
        testHref={testHref}
        topicHref={topicHref}
        testLabel='Return to exercise'
      />
    </main>
  )
}

function AuthenticatedLearningResult({
  result,
  isLoading,
  isUnavailable,
  expired,
  error,
  retry,
  testHref,
  topicHref,
}: {
  result: ReturnType<typeof useLearningResult>['result']
  isLoading: boolean
  isUnavailable: boolean
  expired: boolean
  error: unknown
  retry: () => void
  testHref: string | null
  topicHref: string | null
}) {
  if (isLoading) return <LearningResultSkeleton />
  if (isUnavailable)
    return (
      <UnavailableLearningResult
        expired={expired}
        error={error}
        retry={retry}
        testHref={testHref}
        topicHref={topicHref}
      />
    )
  if (!result)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Result unavailable'
          message='The result could not be loaded.'
          reset={retry}
        />
      </main>
    )

  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <h1 className='text-3xl font-semibold'>{result.content.title}</h1>
      <LearningTestResult result={result} />
      <LearningResultActions
        testHref={testHref}
        topicHref={topicHref}
        testLabel='Take the test again'
      />
    </main>
  )
}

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

  if (resultState.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningResultSkeleton />
  if (resultState.authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={resultState.authState.message}
          reset={resultState.retrySession}
        />
      </main>
    )
  if (resultState.authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='Sign in to view this result'
        description='Results on this route belong to the signed-in learner.'
      />
    )

  return (
    <AuthenticatedLearningResult
      result={resultState.result}
      isLoading={resultState.isLoading}
      isUnavailable={resultState.isUnavailable}
      expired={resultState.expired}
      error={resultState.error}
      retry={resultState.retry}
      testHref={testHref}
      topicHref={topicHref}
    />
  )
}
