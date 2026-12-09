'use client'

import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { getFileUrl } from '@/shared/api'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'
import { Button } from '@/shared/ui/core/button'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS, type useCurrentUserState } from '@/entities/user'
import { useLearningConfirmation } from '../model/use-learning-confirmation'
import { useLearningPlayer } from '../model/use-learning-player'
import { LearningConfirmationDialog } from './learning-confirmation-dialog'
import { LearningPlayerContent } from './learning-player-content'
import { LearningTestResult } from './learning-test-result'
import { LearningPlayerSkeleton } from './skeletons/learning-player-skeleton'

export function LearningPlayerSession({
  testId,
  session,
}: {
  testId: string
  session: ReturnType<typeof useCurrentUserState>
}) {
  const confirmation = useLearningConfirmation()
  const {
    authState,
    opened,
    openingError,
    answers,
    hasPendingSubmission,
    isOpening,
    result,
    resultExpired,
    accessDenied,
    recoveryExpired,
    latestError,
    submissionError,
    isSubmitting,
    isWaitingForConnection,
    isLoadingLatest,
    expired,
    locked,
    signedIn,
    submit,
    retryOpening,
    chooseAnswer,
    toggleAnswer,
    startAgain,
    clearAnswers,
    viewLatest,
  } = useLearningPlayer(testId, session, confirmation.request)
  const sourceAttribution = opened?.sourceAttribution
  const avatarUrl = getFileUrl(sourceAttribution?.avatarKey)
  if (isOpening) return <LearningPlayerSkeleton />
  if (openingError && !opened)
    return (
      <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Test unavailable'
          message={openingError}
          reset={retryOpening}
        />
      </main>
    )
  if (resultExpired) {
    return (
      <main className='mx-auto max-w-4xl space-y-4 p-6'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <h1 className='text-2xl font-semibold'>This result has expired</h1>
        <Button onClick={startAgain}>Take the test again</Button>
      </main>
    )
  }
  if (result)
    return (
      <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <h1 className='text-3xl font-semibold'>{result.content.title}</h1>
        <LearningTestResult result={result} />
        <Button onClick={startAgain}>Take the test again</Button>
        {authState.status === AUTH_STATE_STATUS.GUEST && (
          <p className='text-muted-foreground text-sm'>
            This guest result will be lost when you leave or reload this page.
          </p>
        )}
      </main>
    )

  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <LearningConfirmationDialog confirmation={confirmation} />
      <header>
        <p className='text-muted-foreground text-sm'>Learning test</p>
        <h1 className='mt-1 text-3xl font-semibold'>
          {accessDenied
            ? 'Test access unavailable'
            : (opened?.content.title ?? 'Open test')}
        </h1>
        {!accessDenied && opened?.content.description && (
          <p className='text-muted-foreground mt-2'>
            {opened.content.description}
          </p>
        )}
        {!accessDenied && sourceAttribution && (
          <div className='text-muted-foreground mt-4 flex items-center gap-2 text-sm'>
            <Avatar className='size-7' aria-hidden='true'>
              {avatarUrl ? <AvatarImage src={avatarUrl} alt='' /> : null}
              <AvatarFallback>
                {sourceAttribution.displayName.slice(0, 1).toUpperCase() || 'L'}
              </AvatarFallback>
            </Avatar>
            <span>
              Created by{' '}
              <span className='text-foreground font-medium'>
                {sourceAttribution.displayName}
              </span>
            </span>
          </div>
        )}
      </header>
      {openingError && (
        <section
          className='border-destructive/40 rounded-lg border p-4'
          role='alert'
        >
          <p>{openingError}</p>
          <Button
            className='mt-3'
            variant='outline'
            onClick={() => {
              retryOpening()
            }}
          >
            Retry opening
          </Button>
        </section>
      )}
      {opened && (
        <>
          {!accessDenied && (
            <LearningPlayerContent
              content={opened.content}
              answers={answers}
              disabled={locked}
              onChoose={(questionId, optionId) =>
                chooseAnswer(questionId, optionId)
              }
              onToggle={(questionId, optionId) =>
                toggleAnswer(questionId, optionId)
              }
            />
          )}
          {expired && !hasPendingSubmission && (
            <p
              role='alert'
              className='border-destructive/40 rounded-lg border p-3'
            >
              This opening expired after 24 hours. Open the test again to start
              a new attempt.
              <Button
                className='ml-3'
                variant='outline'
                onClick={() => void startAgain()}
              >
                Open a new attempt
              </Button>
            </p>
          )}
          {expired && hasPendingSubmission && (
            <p
              role='alert'
              className='border-destructive/40 rounded-lg border p-3'
            >
              This opening expired. Retry the same submission to recover a
              result that may already have been saved.
            </p>
          )}
          {recoveryExpired && (
            <p
              role='alert'
              className='border-destructive/40 rounded-lg border p-3'
            >
              The result recovery window expired. Open a new attempt to
              continue.
              <Button
                className='ml-3'
                variant='outline'
                onClick={() => void startAgain()}
              >
                Open a new attempt
              </Button>
            </p>
          )}
          {submissionError && (
            <p
              role='alert'
              className='border-destructive/40 rounded-lg border p-3 text-sm'
            >
              {submissionError}
            </p>
          )}
          {hasPendingSubmission && !accessDenied && (
            <p role='status' className='text-sm'>
              Your answers are ready to submit. If the connection failed, retry
              to check the result without submitting twice.
            </p>
          )}
          {!accessDenied && !recoveryExpired && (
            <div className='flex flex-wrap items-center gap-3'>
              <Button
                onClick={submit}
                disabled={
                  !opened || (expired && !hasPendingSubmission) || isSubmitting
                }
                aria-busy={isSubmitting}
              >
                {isSubmitting && (
                  <Loader2 className='size-4 animate-spin' aria-hidden='true' />
                )}
                {isWaitingForConnection
                  ? 'Waiting for connection…'
                  : isSubmitting
                    ? 'Submitting…'
                    : hasPendingSubmission
                      ? 'Retry same submission'
                      : 'Submit test'}
              </Button>
              {Object.keys(answers).length > 0 && !locked && (
                <Button type='button' variant='outline' onClick={clearAnswers}>
                  Clear answers
                </Button>
              )}
              <span className='text-muted-foreground text-sm'>
                {isWaitingForConnection
                  ? 'The submission will continue when the connection returns.'
                  : 'Unanswered questions will be marked incorrect.'}
              </span>
            </div>
          )}
        </>
      )}
      {signedIn && (
        <section className='flex flex-wrap items-center gap-3 border-t pt-5'>
          <Button
            type='button'
            variant='outline'
            disabled={isLoadingLatest}
            onClick={() => void viewLatest()}
            aria-busy={isLoadingLatest}
          >
            {isLoadingLatest && (
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
            )}
            {isLoadingLatest ? 'Loading result…' : 'View latest result'}
          </Button>
          {latestError && (
            <span role='alert' className='text-sm'>
              {latestError}
            </span>
          )}
        </section>
      )}
      {authState.status === AUTH_STATE_STATUS.GUEST && (
        <p className='text-sm'>
          Want to sign in?{' '}
          <Link href='/sign-in' className='underline'>
            Sign in
          </Link>
          . Guest answers and results are not transferred.
        </p>
      )}
    </main>
  )
}
