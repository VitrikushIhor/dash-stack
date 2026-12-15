'use client'

import Link from 'next/link'
import { AlertCircle, ChevronLeft, Clock } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_PILL_TONE,
  LEARNING_STATE_CARD_HEADING,
  LearningConfirmationDialog,
  LearningErrorState,
  LearningStateCard,
  useLearningConfirmation,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, type useCurrentUserState } from '@/entities/user'
import { useLearningPlayer } from '../model/use-learning-player'
import { LearningPlayerContent } from './learning-player-content'
import { LearningPlayerSkeleton } from './learning-player-skeleton'
import { PlayerAlert } from './player-alert'
import { PlayerAccountCard, PlayerSubmitCard } from './player-aside-cards'
import {
  PlayerAttemptAlerts,
  PlayerHeader,
  PlayerResultView,
} from './player-session-sections'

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
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningErrorState
          title='Test unavailable'
          message={openingError}
          reset={retryOpening}
        />
      </main>
    )
  if (resultExpired) {
    return (
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <LearningStateCard
          icon={Clock}
          tone={LEARNING_PILL_TONE.WARNING}
          heading={LEARNING_STATE_CARD_HEADING.H1}
          title='This result has expired'
          actions={
            <Button variant='outline' onClick={startAgain}>
              Take the test again
            </Button>
          }
        />
      </main>
    )
  }
  if (result)
    return (
      <PlayerResultView
        result={result}
        topicId={topicId}
        isGuest={authState.status === AUTH_STATE_STATUS.GUEST}
        confirmation={
          <LearningConfirmationDialog confirmation={confirmation} />
        }
        onStartAgain={startAgain}
      />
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
      <PlayerHeader opened={opened} accessDenied={accessDenied} />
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
              <PlayerAttemptAlerts
                expired={expired}
                recoveryExpired={recoveryExpired}
                hasPendingSubmission={hasPendingSubmission}
                showPendingNotice={hasPendingSubmission && !accessDenied}
                submissionError={submissionError}
                onStartAgain={startAgain}
              />
            </>
          )}
        </div>
        {(opened || signedIn || showGuestNotice) && (
          <aside className='space-y-4 lg:sticky lg:top-6'>
            {opened && showSubmitPanel && (
              <PlayerSubmitCard
                disabled={(expired && !hasPendingSubmission) || isSubmitting}
                isSubmitting={isSubmitting}
                isWaitingForConnection={isWaitingForConnection}
                hasPendingSubmission={hasPendingSubmission}
                canClear={Object.keys(answers).length > 0 && !locked}
                onSubmit={submit}
                onClear={clearAnswers}
              />
            )}
            {(signedIn || showGuestNotice) && (
              <PlayerAccountCard
                signedIn={signedIn}
                showGuestNotice={showGuestNotice}
                isLoadingLatest={isLoadingLatest}
                latestError={latestError}
                onViewLatest={viewLatest}
              />
            )}
          </aside>
        )}
      </div>
    </main>
  )
}
