'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { useLearningResult } from '../model/use-learning-result'
import { LearningSignInState } from './learning-sign-in-state'
import { LearningTestResult } from './learning-test-result'
import { LearningResultSkeleton } from './skeletons/learning-result-skeleton'

export function LearningResultPage({
  attemptId,
  testId,
  topicId,
}: {
  attemptId: string
  testId?: string
  topicId?: string
}) {
  const {
    authState,
    result,
    isLoading,
    isUnavailable,
    expired,
    error,
    retry,
    retrySession,
  } = useLearningResult(attemptId)
  const testHref =
    testId === undefined
      ? null
      : topicId
        ? `/learning/topics/${encodeURIComponent(topicId)}/exercises/${encodeURIComponent(testId)}`
        : `/learning/tests/${encodeURIComponent(testId)}`
  const topicHref =
    topicId === undefined
      ? null
      : `/learning/topics/${encodeURIComponent(topicId)}`

  if (authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningResultSkeleton />
  if (authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={authState.message}
          reset={retrySession}
        />
      </main>
    )
  if (authState.status !== AUTH_STATE_STATUS.AUTHENTICATED)
    return (
      <LearningSignInState
        title='Sign in to view this result'
        description='Results on this route belong to the signed-in learner.'
      />
    )
  if (isLoading) return <LearningResultSkeleton />
  if (isUnavailable) {
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title={expired ? 'This result has expired' : 'Result unavailable'}
          message={
            expired
              ? 'Authenticated results are available for three days after submission, subject to current access.'
              : error instanceof Error
                ? error.message
                : 'The result could not be loaded.'
          }
          reset={expired ? undefined : retry}
        />
        {testHref && (
          <Button asChild variant='outline'>
            <Link prefetch={false} href={testHref}>
              Return to exercise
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
      </main>
    )
  }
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
      {testHref && (
        <Button asChild variant='outline'>
          <Link prefetch={false} href={testHref}>
            Take the test again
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
    </main>
  )
}
