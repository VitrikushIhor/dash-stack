'use client'

import Link from 'next/link'
import {
  AlertCircle,
  ChevronLeft,
  Clock,
  Loader2,
  TriangleAlert,
  WifiOff,
} from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/core/button'
import { Card, CardContent } from '@/shared/ui/core/card'
import { ErrorFallback } from '@/shared/ui/error-state'
import {
  LEARNING_PILL_TONE,
  LearningConfirmationDialog,
  LearningSourceAttribution,
  LearningStatusPill,
  LearningTestResult,
  useLearningConfirmation,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, type useCurrentUserState } from '@/entities/user'
import { useLearningPlayer } from '../model/use-learning-player'
import { LearningPlayerContent } from './learning-player-content'
import { LearningPlayerSkeleton } from './learning-player-skeleton'
import { PlayerAlert } from './player-alert'

export function LearningPlayerSession({
  testId,
  topicId,
  session,
}: {
  testId: string
  topicId?: string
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
    startAgain,
    clearAnswers,
    viewLatest,
  } = useLearningPlayer(testId, topicId, session, confirmation.request)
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
      <main className='mx-auto max-w-xl px-4 py-12 sm:px-8'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <div className='bg-card flex flex-col items-center gap-4 rounded-xl border p-8 text-center'>
          <span className='bg-warning/20 flex size-12 items-center justify-center rounded-full text-amber-800 dark:text-amber-300'>
            <Clock className='size-6' aria-hidden='true' />
          </span>
          <h1 className='text-2xl font-semibold'>This result has expired</h1>
          <Button variant='outline' onClick={startAgain}>
            Take the test again
          </Button>
        </div>
      </main>
    )
  }
  if (result)
    return (
      <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <h1 className='text-3xl font-semibold'>{result.content.title}</h1>
        <LearningTestResult
          result={result}
          actions={
            <>
              <Button variant='outline' onClick={startAgain}>
                Take the test again
              </Button>
              {topicId && (
                <Button variant='outline' asChild>
                  <Link href={ROUTES.learningTopic(topicId)}>
                    Back to topic
                  </Link>
                </Button>
              )}
            </>
          }
        />
        {authState.status === AUTH_STATE_STATUS.GUEST && (
          <p className='text-muted-foreground text-sm'>
            This guest result will be lost when you leave or reload this page.
          </p>
        )}
      </main>
    )

  const showSubmitPanel = !accessDenied && !recoveryExpired
  const showGuestNotice = authState.status === AUTH_STATE_STATUS.GUEST

  return (
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <LearningConfirmationDialog confirmation={confirmation} />
      {topicId && (
        <Button variant='link' className='h-auto p-0' asChild>
          <Link href={ROUTES.learningTopic(topicId)}>
            <ChevronLeft className='size-4' aria-hidden='true' />
            Back to topic
          </Link>
        </Button>
      )}
      <header className='flex flex-wrap items-start justify-between gap-4'>
        <div>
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
          {!accessDenied && opened && (
            <LearningSourceAttribution attribution={opened.sourceAttribution} />
          )}
        </div>
        {!accessDenied && opened && (
          <LearningStatusPill tone={LEARNING_PILL_TONE.NEUTRAL}>
            <Clock className='size-3.5' aria-hidden='true' />
            This opening is valid for 24 hours
          </LearningStatusPill>
        )}
      </header>
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start'>
        <div className='min-w-0 space-y-6'>
          {openingError && (
            <PlayerAlert
              icon={AlertCircle}
              actionLabel='Retry opening'
              onAction={retryOpening}
            >
              {openingError}
            </PlayerAlert>
          )}
          {opened && (
            <>
              {!accessDenied && (
                <LearningPlayerContent
                  content={opened.content}
                  answers={answers}
                  disabled={locked}
                  onAnswer={(questionId, answer) =>
                    chooseAnswer(questionId, answer)
                  }
                />
              )}
              {expired && !hasPendingSubmission && (
                <PlayerAlert
                  icon={Clock}
                  actionLabel='Open a new attempt'
                  onAction={() => void startAgain()}
                >
                  This opening expired after 24 hours. Open the test again to
                  start a new attempt.
                </PlayerAlert>
              )}
              {expired && hasPendingSubmission && (
                <PlayerAlert icon={Clock}>
                  This opening expired. Retry the same submission to recover a
                  result that may already have been saved.
                </PlayerAlert>
              )}
              {recoveryExpired && (
                <PlayerAlert
                  icon={Clock}
                  actionLabel='Open a new attempt'
                  onAction={() => void startAgain()}
                >
                  The result recovery window expired. Open a new attempt to
                  continue.
                </PlayerAlert>
              )}
              {submissionError && (
                <PlayerAlert icon={AlertCircle}>{submissionError}</PlayerAlert>
              )}
              {hasPendingSubmission && !accessDenied && (
                <output className='block text-sm'>
                  Your answers are ready to submit. If the connection failed,
                  retry to check the result without submitting twice.
                </output>
              )}
            </>
          )}
        </div>
        {(opened || signedIn || showGuestNotice) && (
          <aside className='space-y-4 lg:sticky lg:top-6'>
            {opened && showSubmitPanel && (
              <Card className='gap-3 py-0 shadow-none'>
                <CardContent className='space-y-3 p-4'>
                  <Button
                    onClick={submit}
                    disabled={
                      !opened ||
                      (expired && !hasPendingSubmission) ||
                      isSubmitting
                    }
                    aria-busy={isSubmitting}
                    variant={
                      hasPendingSubmission && !isSubmitting
                        ? 'outline'
                        : 'default'
                    }
                    className={cn(
                      'w-full',
                      hasPendingSubmission &&
                        !isSubmitting &&
                        'border-primary text-primary',
                      isWaitingForConnection && 'bg-muted text-muted-foreground'
                    )}
                  >
                    {isWaitingForConnection ? (
                      <WifiOff className='size-4' aria-hidden='true' />
                    ) : (
                      isSubmitting && (
                        <Loader2
                          className='size-4 animate-spin'
                          aria-hidden='true'
                        />
                      )
                    )}
                    {isWaitingForConnection
                      ? 'Waiting for connection…'
                      : isSubmitting
                        ? 'Submitting…'
                        : hasPendingSubmission
                          ? 'Retry same submission'
                          : 'Submit test'}
                  </Button>
                  <p className='text-muted-foreground text-sm'>
                    {isWaitingForConnection
                      ? 'The submission will continue when the connection returns.'
                      : 'Unanswered questions will be marked incorrect.'}
                  </p>
                  {Object.keys(answers).length > 0 && !locked && (
                    <Button
                      className='w-full'
                      type='button'
                      variant='outline'
                      onClick={clearAnswers}
                    >
                      Clear answers
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
            {(signedIn || showGuestNotice) && (
              <Card className='gap-3 py-0 shadow-none'>
                <CardContent className='space-y-3 p-4'>
                  {signedIn && (
                    <>
                      <Button
                        className='w-full'
                        type='button'
                        variant='outline'
                        disabled={isLoadingLatest}
                        onClick={() => void viewLatest()}
                        aria-busy={isLoadingLatest}
                      >
                        {isLoadingLatest && (
                          <Loader2
                            className='size-4 animate-spin'
                            aria-hidden='true'
                          />
                        )}
                        {isLoadingLatest
                          ? 'Loading result…'
                          : 'View latest result'}
                      </Button>
                      {latestError && (
                        <span role='alert' className='block text-sm'>
                          {latestError}
                        </span>
                      )}
                    </>
                  )}
                  {showGuestNotice && (
                    <div className='bg-warning/20 flex items-start gap-2 rounded-lg p-3 text-sm text-amber-800 dark:text-amber-300'>
                      <TriangleAlert
                        className='mt-0.5 size-4 shrink-0'
                        aria-hidden='true'
                      />
                      <p>
                        Want to sign in?{' '}
                        <Link href={ROUTES.signIn} className='underline'>
                          Sign in
                        </Link>
                        . Guest answers and results are not transferred.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </aside>
        )}
      </div>
    </main>
  )
}
