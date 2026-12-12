import { z } from 'zod'
import { learningDraftSchema } from '../model/learning-content.schema'
import {
  ChangeLearningTestVisibilityDocument,
  CreateLearningTestDocument,
  IssueLearningTestPublicationTicketDocument,
  IssueLearningTestVisibilityTicketDocument,
  LearningTestDraftDocument,
  type LearningTestVisibility,
  PublishLearningTestDocument,
  SaveLearningTestDraftDocument,
} from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const idRevisionSchema = z.object({
  testId: z.string(),
  revision: z.number().int(),
})
const ticketSchema = z.object({ ticket: z.string().min(1) })
const draftSchema = z.object({
  testId: z.string(),
  revision: z.number().int(),
  accessRevision: z.number().int(),
  topicId: z.string().nullable(),
  content: z.unknown(),
})
const publishedSchema = z.object({
  testId: z.string(),
  versionNumber: z.number().int(),
})
const visibilitySchema = z.object({
  testId: z.string(),
  visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']),
  accessRevision: z.number().int(),
})

export const learningAuthoringApi = {
  createTest: () =>
    executeLearningOperation(
      CreateLearningTestDocument,
      {},
      z.object({ createLearningTest: idRevisionSchema })
    ).then((data) => data.createLearningTest),
  getDraft: async (testId: string) => {
    const result = await executeLearningOperation(
      LearningTestDraftDocument,
      { testId },
      z.object({ learningTestDraft: draftSchema })
    ).then((data) => data.learningTestDraft)
    const parsed = learningDraftSchema.safeParse(result.content)
    if (!parsed.success)
      throw new Error('The saved draft has an unsupported format.')
    return { ...result, content: parsed.data }
  },
  saveDraft: (
    testId: string,
    expectedRevision: number,
    content: z.infer<typeof learningDraftSchema>
  ) =>
    executeLearningOperation(
      SaveLearningTestDraftDocument,
      { testId, expectedRevision, content },
      z.object({ saveLearningTestDraft: idRevisionSchema })
    ).then((data) => data.saveLearningTestDraft),
  issuePublicationTicket: (testId: string, expectedRevision: number) =>
    executeLearningOperation(
      IssueLearningTestPublicationTicketDocument,
      { testId, expectedRevision },
      z.object({ issueLearningTestPublicationTicket: ticketSchema })
    ).then((data) => data.issueLearningTestPublicationTicket),
  publishTest: (testId: string, expectedRevision: number, ticket: string) =>
    executeLearningOperation(
      PublishLearningTestDocument,
      { testId, expectedRevision, ticket },
      z.object({ publishLearningTest: publishedSchema })
    ).then((data) => data.publishLearningTest),
  issueVisibilityTicket: (
    testId: string,
    expectedAccessRevision: number,
    visibility: LearningTestVisibility
  ) =>
    executeLearningOperation(
      IssueLearningTestVisibilityTicketDocument,
      { testId, expectedAccessRevision, visibility },
      z.object({ issueLearningTestVisibilityTicket: ticketSchema })
    ).then((data) => data.issueLearningTestVisibilityTicket),
  changeVisibility: (
    testId: string,
    expectedAccessRevision: number,
    visibility: LearningTestVisibility,
    ticket: string
  ) =>
    executeLearningOperation(
      ChangeLearningTestVisibilityDocument,
      { testId, expectedAccessRevision, visibility, ticket },
      z.object({ changeLearningTestVisibility: visibilitySchema })
    ).then((data) => data.changeLearningTestVisibility),
}
