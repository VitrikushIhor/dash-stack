import { type ReactNode } from 'react'
import Link from 'next/link'
import { AlertCircle, Clock } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_PILL_TONE,
  type LearningResult,
  LearningSourceAttribution,
  LearningStatusPill,
  LearningTestResult,
} from '@/entities/learning'
import { type OpenedLearningTest } from '../model/use-learning-opening'
import { PlayerAlert } from './player-alert'

export function PlayerResultView({
  result,
  topicId,
  isGuest,
  confirmation,
  onStartAgain,
}: {
  result: LearningResult
  topicId?: string
  isGuest: boolean
  confirmation: ReactNode
  onStartAgain: () => void
}) {
  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      {confirmation}
      <h1 className='text-3xl font-semibold'>{result.content.title}</h1>
      <LearningTestResult
        result={result}
        actions={
          <>
            <Button variant='outline' onClick={onStartAgain}>
              Take the test again
            </Button>
            {topicId && (
              <Button variant='outline' asChild>
                <Link href={ROUTES.learningTopic(topicId)}>Back to topic</Link>
              </Button>
            )}
          </>
        }
      />
      {isGuest && (
        <p className='text-muted-foreground text-sm'>
          This guest result will be lost when you leave or reload this page.
        </p>
      )}
    </main>
  )
}

export function PlayerHeader({
  opened,
  accessDenied,
}: {
  opened: OpenedLearningTest | null
  accessDenied: boolean
}) {
  const visible = accessDenied ? null : opened

  return (
    <header className='flex flex-wrap items-start justify-between gap-4'>
      <div>
        <p className='text-muted-foreground text-sm'>Learning test</p>
        <h1 className='mt-1 text-3xl font-semibold'>
          {accessDenied
            ? 'Test access unavailable'
            : (opened?.content.title ?? 'Open test')}
        </h1>
        {visible?.content.description && (
          <p className='text-muted-foreground mt-2'>
            {visible.content.description}
          </p>
        )}
        {visible && (
          <LearningSourceAttribution attribution={visible.sourceAttribution} />
        )}
      </div>
      {visible && (
        <LearningStatusPill tone={LEARNING_PILL_TONE.NEUTRAL}>
          <Clock className='size-3.5' aria-hidden='true' />
          This opening is valid for 24 hours
        </LearningStatusPill>
      )}
    </header>
  )
}

export function PlayerAttemptAlerts({
  expired,
  recoveryExpired,
  hasPendingSubmission,
  showPendingNotice,
  submissionError,
  onStartAgain,
}: {
  expired: boolean
  recoveryExpired: boolean
  hasPendingSubmission: boolean
  showPendingNotice: boolean
  submissionError: string | null
  onStartAgain: () => void
}) {
  return (
    <>
      {expired && !hasPendingSubmission && (
        <PlayerAlert
          icon={Clock}
          actionLabel='Open a new attempt'
          onAction={onStartAgain}
        >
          This opening expired after 24 hours. Open the test again to start a
          new attempt.
        </PlayerAlert>
      )}
      {expired && hasPendingSubmission && (
        <PlayerAlert icon={Clock}>
          This opening expired. Retry the same submission to recover a result
          that may already have been saved.
        </PlayerAlert>
      )}
      {recoveryExpired && (
        <PlayerAlert
          icon={Clock}
          actionLabel='Open a new attempt'
          onAction={onStartAgain}
        >
          The result recovery window expired. Open a new attempt to continue.
        </PlayerAlert>
      )}
      {submissionError && (
        <PlayerAlert icon={AlertCircle}>{submissionError}</PlayerAlert>
      )}
      {showPendingNotice && (
        <output className='block text-sm'>
          Your answers are ready to submit. If the connection failed, retry to
          check the result without submitting twice.
        </output>
      )}
    </>
  )
}
