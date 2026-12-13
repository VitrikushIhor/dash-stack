import { z } from 'zod'
import {
  type LearningTopicDraftContent,
  learningTopicDraftContentSchema,
  learningTopicDraftSchema,
} from '../../model/learning-topic-content.schema'
import {
  changedTopicVisibilitySchema,
  copiedExerciseSchema,
  copySourcesPageSchema,
  createdTopicSchema,
  deletedTopicSchema,
  publicationTicketSchema,
  publishedTopicSchema,
  removedExerciseSchema,
  restoredExerciseSchema,
  savedTopicSchema,
  topicDraftResponseSchema,
} from '../../model/schemas/topic-authoring.schema'
import {
  ChangeLearningTopicVisibilityDocument,
  CopyLearningTestToTopicDocument,
  CreateLearningTopicDocument,
  DeleteLearningTopicDocument,
  IssueLearningTopicPublicationTicketDocument,
  IssueLearningTopicVisibilityTicketDocument,
  type LearningTestCopySnapshot,
  LearningTestCopySourcesDocument,
  type LearningTestCopySourcesQueryVariables,
  type LearningTestVisibility,
  type LearningTopicDeletionChoice,
  LearningTopicDraftDocument,
  type LearningTopicExerciseRemovalChoice,
  PublishLearningTopicDocument,
  RemoveLearningTopicExerciseDocument,
  RestoreLearningTopicExerciseDocument,
  SaveLearningTopicDraftDocument,
  executeLearningOperation,
} from '../graphql'

export const topicAuthoringApi = {
  create: (operationId: string) =>
    executeLearningOperation(
      CreateLearningTopicDocument,
      { operationId },
      z.object({ createLearningTopic: createdTopicSchema })
    ).then(({ createLearningTopic }) => createLearningTopic),

  getDraft: async (topicId: string) => {
    const result = await executeLearningOperation(
      LearningTopicDraftDocument,
      { topicId },
      z.object({ learningTopicDraft: topicDraftResponseSchema })
    ).then(({ learningTopicDraft }) => learningTopicDraft)
    const parsed = learningTopicDraftSchema.safeParse(result)
    if (!parsed.success)
      throw new Error(
        'Learning service returned a draft with an unsupported format.'
      )
    const parsedContent = learningTopicDraftContentSchema.safeParse(
      parsed.data.content
    )
    if (!parsedContent.success)
      throw new Error(
        'Learning service returned a draft with an unsupported format.'
      )
    return { ...parsed.data, content: parsedContent.data }
  },

  issueVisibilityTicket: (
    topicId: string,
    expectedAccessRevision: number,
    visibility: LearningTestVisibility
  ) =>
    executeLearningOperation(
      IssueLearningTopicVisibilityTicketDocument,
      { topicId, expectedAccessRevision, visibility },
      z.object({ issueLearningTopicVisibilityTicket: publicationTicketSchema })
    ).then(
      ({ issueLearningTopicVisibilityTicket }) =>
        issueLearningTopicVisibilityTicket
    ),

  changeVisibility: (
    topicId: string,
    expectedAccessRevision: number,
    visibility: LearningTestVisibility,
    ticket: string
  ) =>
    executeLearningOperation(
      ChangeLearningTopicVisibilityDocument,
      { topicId, expectedAccessRevision, visibility, ticket },
      z.object({ changeLearningTopicVisibility: changedTopicVisibilitySchema })
    ).then(
      ({ changeLearningTopicVisibility }) => changeLearningTopicVisibility
    ),

  saveDraft: (
    topicId: string,
    expectedRevision: number,
    content: LearningTopicDraftContent,
    exerciseOrder: string[]
  ) =>
    executeLearningOperation(
      SaveLearningTopicDraftDocument,
      { topicId, expectedRevision, content, exerciseOrder },
      z.object({ saveLearningTopicDraft: savedTopicSchema })
    ).then(({ saveLearningTopicDraft }) => saveLearningTopicDraft),

  copyExercise: (
    topicId: string,
    sourceTestId: string,
    sourceSnapshot: LearningTestCopySnapshot,
    expectedSourceRevision: number,
    expectedTopicRevision: number,
    operationId: string
  ) =>
    executeLearningOperation(
      CopyLearningTestToTopicDocument,
      {
        topicId,
        sourceTestId,
        sourceSnapshot,
        expectedSourceRevision,
        expectedTopicRevision,
        operationId,
      },
      z.object({ copyLearningTestToTopic: copiedExerciseSchema })
    ).then(({ copyLearningTestToTopic }) => copyLearningTestToTopic),

  issuePublicationTicket: (topicId: string, expectedRevision: number) =>
    executeLearningOperation(
      IssueLearningTopicPublicationTicketDocument,
      { topicId, expectedRevision },
      z.object({ issueLearningTopicPublicationTicket: publicationTicketSchema })
    ).then(
      ({ issueLearningTopicPublicationTicket }) =>
        issueLearningTopicPublicationTicket
    ),

  publish: (topicId: string, expectedRevision: number, ticket: string) =>
    executeLearningOperation(
      PublishLearningTopicDocument,
      { topicId, expectedRevision, ticket },
      z.object({ publishLearningTopic: publishedTopicSchema })
    ).then(({ publishLearningTopic }) => publishLearningTopic),

  removeExercise: (
    topicId: string,
    testId: string,
    expectedRevision: number,
    choice: LearningTopicExerciseRemovalChoice,
    operationId: string
  ) =>
    executeLearningOperation(
      RemoveLearningTopicExerciseDocument,
      { topicId, testId, expectedRevision, choice, operationId },
      z.object({ removeLearningTopicExercise: removedExerciseSchema })
    ).then(({ removeLearningTopicExercise }) => removeLearningTopicExercise),

  restoreExercise: (
    topicId: string,
    testId: string,
    expectedRevision: number,
    operationId: string
  ) =>
    executeLearningOperation(
      RestoreLearningTopicExerciseDocument,
      { topicId, testId, expectedRevision, operationId },
      z.object({ restoreLearningTopicExercise: restoredExerciseSchema })
    ).then(({ restoreLearningTopicExercise }) => restoreLearningTopicExercise),

  deleteTopic: (
    topicId: string,
    expectedRevision: number,
    choice: LearningTopicDeletionChoice,
    operationId: string
  ) =>
    executeLearningOperation(
      DeleteLearningTopicDocument,
      { topicId, expectedRevision, choice, operationId },
      z.object({ deleteLearningTopic: deletedTopicSchema })
    ).then(({ deleteLearningTopic }) => deleteLearningTopic),

  searchCopySources: (variables: LearningTestCopySourcesQueryVariables) =>
    executeLearningOperation(
      LearningTestCopySourcesDocument,
      variables,
      z.object({ learningTestCopySources: copySourcesPageSchema })
    ).then(({ learningTestCopySources }) => learningTestCopySources),
}
