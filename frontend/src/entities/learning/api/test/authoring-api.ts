import { z } from 'zod'
import { learningDraftSchema } from '../../model/learning-content.schema'
import {
  draftSchema,
  idRevisionSchema,
  publishedSchema,
  ticketSchema,
  visibilitySchema,
} from '../../model/schemas/test-authoring.schema'
import {
  ChangeLearningTestVisibilityDocument,
  CreateLearningTestDocument,
  IssueLearningTestPublicationTicketDocument,
  IssueLearningTestVisibilityTicketDocument,
  LearningTestDraftDocument,
  type LearningTestVisibility,
  PublishLearningTestDocument,
  SaveLearningTestDraftDocument,
  executeLearningOperation,
} from '../graphql'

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
