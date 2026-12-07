'use client'

import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { LearningAnswer } from '../api/learning-types'
import { useIssueLearningSubmissionTicket } from '../api/mutations/use-issue-learning-submission-ticket'
import {
  type LearningSubmissionOperation,
  useSubmitLearningTestMutation,
} from '../api/mutations/use-submit-learning-test-mutation'
import type { LearningResult } from './learning-content'
import {
  isLearningAccessDenied,
  isLearningOperationTerminal,
  isLearningReceiptExpired,
  learningErrorMessage,
} from './learning-errors'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  canCountTextAnswerGraphemes,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'
import type { OpenedLearningTest } from './use-learning-opening'

export function useLearningSubmission({
  opened,
  isActive,
  onSubmitted,
}: {
  opened: OpenedLearningTest | null
  isActive: () => boolean
  onSubmitted: (result: LearningResult) => void
}) {
  const [operation, setOperation] =
    useState<LearningSubmissionOperation | null>(null)
  const [isIssuingTicket, setIsIssuingTicket] = useState(false)
  const [ticketError, setTicketError] = useState<string | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)
  const [recoveryExpired, setRecoveryExpired] = useState(false)
  const busyRef = useRef(false)
  const ticketMutation = useIssueLearningSubmissionTicket()
  const mutation = useSubmitLearningTestMutation({
    onSuccess: (result) => {
      if (!isActive()) return
      setOperation(null)
      onSubmitted(result)
    },
    onError: (error) => {
      if (!isActive()) return
      if (isLearningOperationTerminal(error)) {
        setOperation(null)
        if (isLearningReceiptExpired(error)) setRecoveryExpired(true)
      }
      if (isLearningAccessDenied(error)) {
        setAccessDenied(true)
        setOperation(null)
        setTicketError(null)
      }
      toast.error(learningErrorMessage(error))
    },
    onSettled: () => {
      busyRef.current = false
    },
  })

  const submit = async (
    answers: Readonly<Record<string, string | readonly string[]>>
  ) => {
    if (
      !opened ||
      busyRef.current ||
      (Date.now() >= Date.parse(opened.expiresAt) && operation === null)
    )
      return
    const invalidTextQuestion = opened.content.groups
      .flatMap((group) => group.questions)
      .find((question) => {
        if (question.kind !== 'TEXT') return false
        if (!canCountTextAnswerGraphemes()) return true
        const answer = answers[question.questionId]
        const value = typeof answer === 'string' ? answer : ''
        return (
          !isPersistableTextAnswer(value) ||
          countTextAnswerGraphemes(value) > MAX_TEXT_ANSWER_GRAPHEMES
        )
      })
    if (invalidTextQuestion?.kind === 'TEXT') {
      const answer = answers[invalidTextQuestion.questionId]
      const value = typeof answer === 'string' ? answer : ''
      const message = !isPersistableTextAnswer(value)
        ? 'A text answer contains unsupported characters. Remove NUL or invalid Unicode characters before submitting.'
        : !canCountTextAnswerGraphemes()
          ? 'This browser cannot validate text answer length. Update your browser to submit this answer.'
          : `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
      setTicketError(message)
      toast.error(message)
      return
    }
    busyRef.current = true
    setTicketError(null)
    if (operation) {
      mutation.mutate(operation)
      return
    }
    setIsIssuingTicket(true)
    const snapshot: LearningAnswer[] = opened.content.groups.flatMap((group) =>
      group.questions.map((question) => {
        const answer = answers[question.questionId]
        if (question.kind === 'SINGLE_CHOICE') {
          return {
            questionId: question.questionId,
            kind: question.kind,
            selectedOptionId: typeof answer === 'string' ? answer : null,
          }
        }
        if (question.kind === 'MULTIPLE_CHOICE') {
          return {
            questionId: question.questionId,
            kind: question.kind,
            selectedOptionIds:
              typeof answer === 'string' || answer === undefined
                ? []
                : [...answer],
          }
        }
        return {
          questionId: question.questionId,
          kind: question.kind,
          text: typeof answer === 'string' ? answer : '',
        }
      })
    )
    try {
      const { ticket } = await ticketMutation.mutateAsync({
        openingId: opened.openingId,
        answers: snapshot,
      })
      if (!isActive()) return
      const pending: LearningSubmissionOperation = {
        openingId: opened.openingId,
        openingCapability: opened.openingCapability,
        ticket,
        answers: snapshot,
      }
      setOperation(pending)
      mutation.mutate(pending)
    } catch (failure: unknown) {
      busyRef.current = false
      if (!isActive()) return
      mutation.reset()
      setTicketError(learningErrorMessage(failure))
      if (isLearningAccessDenied(failure)) setAccessDenied(true)
      toast.error(learningErrorMessage(failure))
    } finally {
      if (isActive()) setIsIssuingTicket(false)
    }
  }
  const resetMutation = mutation.reset
  const resetTicketMutation = ticketMutation.reset
  const reset = useCallback(() => {
    busyRef.current = false
    setOperation(null)
    setTicketError(null)
    setIsIssuingTicket(false)
    setAccessDenied(false)
    setRecoveryExpired(false)
    resetMutation()
    resetTicketMutation()
  }, [resetMutation, resetTicketMutation])

  return {
    submit,
    reset,
    isSubmitting: mutation.isPending,
    isIssuingTicket,
    isWaitingForConnection: ticketMutation.isPaused || mutation.isPaused,
    hasPendingSubmission: operation !== null && !accessDenied,
    isLocked:
      accessDenied ||
      operation !== null ||
      isIssuingTicket ||
      mutation.isPending,
    error:
      ticketError ??
      (mutation.isError ? learningErrorMessage(mutation.error) : null),
    accessDenied:
      accessDenied ||
      isLearningAccessDenied(mutation.error) ||
      isLearningAccessDenied(ticketMutation.error),
    recoveryExpired,
    canEdit: () => !busyRef.current && operation === null,
  }
}
