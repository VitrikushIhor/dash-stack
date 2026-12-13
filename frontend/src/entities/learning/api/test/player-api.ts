import { z } from 'zod'
import type { LearningAnswer } from '../../model/learning-answer'
import {
  learningResultSchema,
  playerContentSchema,
} from '../../model/learning-content.schema'
import {
  openingSchema,
  ticketSchema,
} from '../../model/schemas/test-player.schema'
import {
  IssueLearningTestOpeningTicketDocument,
  IssueLearningTestSubmissionTicketDocument,
  LatestLearningTestResultDocument,
  LearningApiError,
  LearningTestResultDocument,
  OpenLearningTestDocument,
  SubmitLearningTestDocument,
  executeLearningOperation,
} from '../graphql'

export const learningPlayerApi = {
  issueOpeningTicket: (testId: string) =>
    executeLearningOperation(
      IssueLearningTestOpeningTicketDocument,
      { testId },
      z.object({ issueLearningTestOpeningTicket: ticketSchema })
    ).then((data) => data.issueLearningTestOpeningTicket),
  openTest: async (testId: string, ticket: string) => {
    const result = await executeLearningOperation(
      OpenLearningTestDocument,
      { testId, ticket },
      z.object({ openLearningTest: openingSchema })
    ).then((data) => data.openLearningTest)
    const parsed = playerContentSchema.safeParse(result.content)
    if (!parsed.success)
      throw new LearningApiError('The opened test has an unsupported format.')
    return { ...result, content: parsed.data }
  },
  issueSubmissionTicket: (
    openingId: string,
    answers: readonly LearningAnswer[]
  ) =>
    executeLearningOperation(
      IssueLearningTestSubmissionTicketDocument,
      { openingId, answers },
      z.object({ issueLearningTestSubmissionTicket: ticketSchema })
    ).then((data) => data.issueLearningTestSubmissionTicket),
  submitTest: (
    openingId: string,
    ticket: string,
    answers: readonly LearningAnswer[],
    openingCapability?: string
  ) =>
    executeLearningOperation(
      SubmitLearningTestDocument,
      {
        openingId,
        ticket,
        answers,
        ...(openingCapability ? { openingCapability } : {}),
      },
      z.object({ submitLearningTest: learningResultSchema })
    ).then((data) => data.submitLearningTest),
  getResult: (attemptId: string, resultCapability?: string) =>
    executeLearningOperation(
      LearningTestResultDocument,
      { attemptId, ...(resultCapability ? { resultCapability } : {}) },
      z.object({ learningTestResult: learningResultSchema })
    ).then((data) => data.learningTestResult),
  latestResult: (testId: string) =>
    executeLearningOperation(
      LatestLearningTestResultDocument,
      { testId },
      z.object({ latestLearningTestResult: learningResultSchema.nullable() })
    ).then((data) => data.latestLearningTestResult),
}
