'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AUTH_STATE_STATUS, type useCurrentUserState } from '@/entities/user'
import type { LearningResult } from './learning-content'
import { useLatestLearningResult } from './use-latest-learning-result'
import type { RequestLearningConfirmation } from './use-learning-confirmation'
import { useLearningExpiry } from './use-learning-expiry'
import { useLearningNavigationWarning } from './use-learning-navigation-warning'
import { useLearningOpening } from './use-learning-opening'
import { useLearningPageLifetime } from './use-learning-page-lifetime'
import { useLearningSubmission } from './use-learning-submission'

export function useLearningPlayer(
  testId: string,
  { authState }: ReturnType<typeof useCurrentUserState>,
  requestConfirmation: RequestLearningConfirmation
) {
  const router = useRouter()
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [result, setResult] = useState<LearningResult | null>(null)
  const { isActive, deactivate } = useLearningPageLifetime()
  const signedIn = authState.status === AUTH_STATE_STATUS.AUTHENTICATED
  const opening = useLearningOpening(
    testId,
    signedIn || authState.status === AUTH_STATE_STATUS.GUEST,
    isActive
  )
  const submission = useLearningSubmission({
    opened: opening.opened,
    isActive,
    onSubmitted: (submitted) => {
      setResult(submitted)
      setAnswers({})
      if (signedIn)
        router.push(
          `/learning/results/${submitted.attemptId}?testId=${encodeURIComponent(testId)}`
        )
    },
  })
  const latest = useLatestLearningResult(testId, isActive)
  const deadlineReached = useLearningExpiry(
    result?.expiresAt ?? opening.opened?.expiresAt
  )
  const hasAnswers = Object.keys(answers).length > 0

  useLearningNavigationWarning(
    result === null ? hasAnswers || submission.hasPendingSubmission : !signedIn,
    signedIn
      ? 'Leave without submitting? Your answers in this tab will be lost.'
      : 'Leaving this page will discard your guest answers and result. They will not be transferred when you sign in. Continue?',
    requestConfirmation
  )
  const { invalidate } = opening
  const resetSubmission = submission.reset
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      deactivate()
      invalidate()
      setAnswers({})
      setResult(null)
      resetSubmission()
      window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [deactivate, invalidate, resetSubmission])

  const restart = () => {
    opening.reset()
    setAnswers({})
    setResult(null)
    submission.reset()
    opening.retry()
  }
  const startAgain = () => {
    if (submission.isSubmitting || submission.isIssuingTicket) return
    if (!result && hasAnswers) {
      requestConfirmation({
        action: 'restart',
        title: 'Start a new attempt',
        description: 'Start a new attempt and discard your current answers?',
        onConfirm: restart,
      })
      return
    }
    restart()
  }
  const viewLatest = () => {
    if (hasAnswers) {
      requestConfirmation({
        action: 'latest-result',
        title: 'View latest result',
        description:
          'Leave without submitting? Your answers in this tab will be lost.',
        onConfirm: () => latest.load(),
      })
      return
    }
    latest.load()
  }
  const clearAnswers = () => {
    if (!hasAnswers || result || !submission.canEdit()) return
    requestConfirmation({
      action: 'clear-answers',
      title: 'Clear answers',
      description: 'Clear your answers and keep this test opening?',
      onConfirm: () => setAnswers({}),
    })
  }

  return {
    authState,
    signedIn,
    opened: opening.opened,
    isOpening: opening.isLoading,
    openingError: opening.error,
    retryOpening: opening.retry,
    answers,
    result,
    hasPendingSubmission: submission.hasPendingSubmission,
    recoveryExpired: submission.recoveryExpired,
    resultExpired: result !== null && deadlineReached,
    expired: result === null && deadlineReached,
    locked: submission.isLocked || deadlineReached,
    accessDenied: submission.accessDenied || latest.accessDenied,
    submissionError: submission.error,
    isWaitingForConnection: submission.isWaitingForConnection,
    isSubmitting: submission.isSubmitting || submission.isIssuingTicket,
    isLoadingLatest: latest.isLoading,
    latestError: latest.error,
    submit: () => {
      if (!result) void submission.submit(answers)
    },
    chooseAnswer: (questionId: string, optionId: string) => {
      if (submission.canEdit() && !result && !deadlineReached)
        setAnswers((current) => ({ ...current, [questionId]: [optionId] }))
    },
    toggleAnswer: (questionId: string, optionId: string) => {
      if (submission.canEdit() && !result && !deadlineReached)
        setAnswers((current) => {
          const selected = current[questionId] ?? []
          const next = selected.includes(optionId)
            ? selected.filter((selectedId) => selectedId !== optionId)
            : [...selected, optionId]
          const nextAnswers = { ...current, [questionId]: next }
          if (next.length === 0) delete nextAnswers[questionId]
          return nextAnswers
        })
    },
    startAgain,
    clearAnswers,
    viewLatest,
  }
}
