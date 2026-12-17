'use client'

import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  GAP_MODE,
  type LearningAnswer,
  type LearningAnswerValue,
  type LearningResult,
  MAX_TEXT_ANSWER_GRAPHEMES,
  QUESTION_KIND,
  countTextAnswerGraphemes,
  hasAnswerValue,
  isLearningAccessDenied,
  isLearningOpeningExpired,
  isLearningOperationTerminal,
  isLearningReceiptExpired,
  isPersistableTextAnswer,
  learningErrorMessage,
  readAnswerMap,
  readAnswerValue,
} from '@/entities/learning'
import { useIssueLearningSubmissionTicket } from '../api/use-issue-learning-submission-ticket'
import {
  type LearningSubmissionOperation,
  useSubmitLearningTestMutation,
} from '../api/use-submit-learning-test-mutation'
import type { OpenedLearningTest } from './use-learning-opening'

type PlayerQuestion =
  OpenedLearningTest['content']['groups'][number]['questions'][number]
type PlayerGapsQuestion = Extract<
  PlayerQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type AnswerValues = Readonly<Record<string, LearningAnswerValue>>

// Each typed answer is named the way its field is labelled, so a learner can find
// the answer that blocks submission.
type TypedAnswer = {
  label: string
  text: string
}

function typedAnswersOf(
  question: PlayerQuestion,
  questionNumber: number,
  answers: AnswerValues
): TypedAnswer[] {
  if (question.kind === QUESTION_KIND.TEXT)
    return [
      {
        label: `Text answer for question ${questionNumber}`,
        text: readAnswerValue(answers, question.questionId),
      },
    ]
  if (question.kind !== QUESTION_KIND.GAPS) return []
  const gapAnswers = readAnswerMap(answers, question.questionId)
  return question.configuration.gaps.flatMap((gap, gapIndex) =>
    gap.mode === GAP_MODE.TEXT
      ? [
          {
            label: `Answer for gap ${gapIndex + 1} in question ${questionNumber}`,
            text: gapAnswers[gap.gapId] ?? '',
          },
        ]
      : []
  )
}

function typedAnswerErrorOf({ label, text }: TypedAnswer): string | null {
  if (!isPersistableTextAnswer(text))
    return `${label} contains unsupported characters. Remove NUL or invalid Unicode characters before submitting.`
  if (countTextAnswerGraphemes(text) > MAX_TEXT_ANSWER_GRAPHEMES)
    return `${label} must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
  return null
}

function gapsAnswerOf(
  question: PlayerGapsQuestion,
  answers: AnswerValues
): LearningAnswer {
  const gapAnswers = readAnswerMap(answers, question.questionId)
  return {
    questionId: question.questionId,
    kind: QUESTION_KIND.GAPS,
    gaps: question.configuration.gaps.map((gap) =>
      gap.mode === GAP_MODE.TEXT
        ? {
            gapId: gap.gapId,
            mode: gap.mode,
            text: gapAnswers[gap.gapId] ?? '',
          }
        : {
            gapId: gap.gapId,
            mode: gap.mode,
            selectedOptionId: gapAnswers[gap.gapId] ?? null,
          }
    ),
  }
}

function matchingAnswerOf(
  question: Extract<PlayerQuestion, { kind: typeof QUESTION_KIND.MATCHING }>,
  answers: AnswerValues
): LearningAnswer {
  const selectedRightIds = readAnswerMap(answers, question.questionId)
  return {
    questionId: question.questionId,
    kind: QUESTION_KIND.MATCHING,
    pairs: question.configuration.left.flatMap(({ elementId }) => {
      const rightId = selectedRightIds[elementId]
      return rightId ? [{ leftId: elementId, rightId }] : []
    }),
  }
}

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
  const [openingExpired, setOpeningExpired] = useState(false)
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
        if (isLearningOpeningExpired(error)) setOpeningExpired(true)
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
    answers: Readonly<Record<string, LearningAnswerValue>>
  ) => {
    if (
      !opened ||
      busyRef.current ||
      (Date.now() >= Date.parse(opened.expiresAt) && operation === null)
    )
      return
    const typedAnswerError = opened.content.groups
      .flatMap((group) => group.questions)
      .flatMap((question, index) =>
        typedAnswersOf(question, index + 1, answers)
      )
      .map(typedAnswerErrorOf)
      .find((error) => error !== null)
    if (typedAnswerError) {
      const message = typedAnswerError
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
      group.questions.map((question): LearningAnswer => {
        const answer = answers[question.questionId]
        if (question.kind === QUESTION_KIND.TEXT)
          return {
            questionId: question.questionId,
            kind: QUESTION_KIND.TEXT,
            text: readAnswerValue(answers, question.questionId),
          }
        if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE)
          return {
            questionId: question.questionId,
            kind: QUESTION_KIND.MULTIPLE_CHOICE,
            selectedOptionIds: Array.isArray(answer) ? [...answer] : [],
          }
        if (question.kind === QUESTION_KIND.GAPS)
          return gapsAnswerOf(question, answers)
        if (question.kind === QUESTION_KIND.MATCHING)
          return matchingAnswerOf(question, answers)
        return {
          questionId: question.questionId,
          kind: QUESTION_KIND.SINGLE_CHOICE,
          selectedOptionId:
            hasAnswerValue(answers, question.questionId) &&
            typeof answer === 'string'
              ? answer
              : null,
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
    setOpeningExpired(false)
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
    openingExpired,
    canEdit: () => !busyRef.current && operation === null,
  }
}
