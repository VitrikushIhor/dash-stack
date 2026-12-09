'use client'

import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { LearningAnswer } from '../api/learning-types'
import { useIssueLearningSubmissionTicket } from '../api/mutations/use-issue-learning-submission-ticket'
import {
  type LearningSubmissionOperation,
  useSubmitLearningTestMutation,
} from '../api/mutations/use-submit-learning-test-mutation'
import type { LearningPlayerContent, LearningResult } from './learning-content'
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
    const invalidTextQuestion = findInvalidTextQuestion(opened.content, answers)
    if (invalidTextQuestion) {
      const answer = answers[invalidTextQuestion.questionId]
      const value = typeof answer === 'string' ? answer : ''
      const message = getTextAnswerValidationMessage(value)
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
    const snapshot = createAnswerSnapshot(opened.content, answers)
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

type TextPlayerQuestion = Extract<
  LearningPlayerContent['groups'][number]['questions'][number],
  { kind: 'TEXT' }
>

function findInvalidTextQuestion(
  content: LearningPlayerContent,
  answers: Readonly<Record<string, string | readonly string[]>>
): TextPlayerQuestion | undefined {
  const canCount = canCountTextAnswerGraphemes()
  return content.groups
    .flatMap((group) => group.questions)
    .find((question): question is TextPlayerQuestion => {
      if (question.kind !== 'TEXT') return false
      const answer = answers[question.questionId]
      const value = typeof answer === 'string' ? answer : ''
      if (!isPersistableTextAnswer(value) || !canCount) return true
      return countTextAnswerGraphemes(value) > MAX_TEXT_ANSWER_GRAPHEMES
    })
}

function getTextAnswerValidationMessage(value: string): string {
  if (!isPersistableTextAnswer(value)) {
    return 'A text answer contains unsupported characters. Remove NUL or invalid Unicode characters before submitting.'
  }
  if (!canCountTextAnswerGraphemes()) {
    return 'This browser cannot validate text answer length. Update your browser to submit this answer.'
  }
  return `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} graphemes or fewer.`
}

function createAnswerSnapshot(
  content: LearningPlayerContent,
  answers: Readonly<Record<string, string | readonly string[]>>
): LearningAnswer[] {
  return content.groups.flatMap((group) =>
    group.questions.map((question) =>
      createQuestionAnswer(question, answers[question.questionId])
    )
  )
}

function createQuestionAnswer(
  question: LearningPlayerContent['groups'][number]['questions'][number],
  answer: string | readonly string[] | undefined
): LearningAnswer {
  switch (question.kind) {
    case 'SINGLE_CHOICE':
      return {
        questionId: question.questionId,
        kind: question.kind,
        selectedOptionId: typeof answer === 'string' ? answer : null,
      }
    case 'MULTIPLE_CHOICE':
      return {
        questionId: question.questionId,
        kind: question.kind,
        selectedOptionIds:
          typeof answer === 'string' || answer === undefined ? [] : [...answer],
      }
    case 'TEXT':
      return {
        questionId: question.questionId,
        kind: question.kind,
        text: typeof answer === 'string' ? answer : '',
      }
  }
}
