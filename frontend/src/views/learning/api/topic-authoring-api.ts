import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'
import { LEARNING_TEST_VISIBILITY } from '../model/learning-test-visibility'
import {
  type LearningTopicDraftContent,
  learningTopicDraftContentSchema,
  learningTopicDraftSchema,
} from '../model/learning-topic-content.schema'
import {
  TOPIC_EXERCISE_REMOVAL_RESULTS,
  TOPIC_EXERCISE_STATUSES,
} from '../model/learning-topic-exercise'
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
} from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const createdTopicSchema = z.object({
  topicId: z.string(),
  revision: z.number().int(),
})
const savedTopicSchema = z.object({
  topicId: z.string(),
  revision: z.number().int(),
})
const publicationTicketSchema = z.object({
  ticket: z.string().min(1),
  admissionDeadline: z.number(),
})
const publishedTopicSchema = z.object({
  topicId: z.string(),
  versionNumber: z.number().int(),
})
const copiedExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
})
const removedExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
  result: z.enum(TOPIC_EXERCISE_REMOVAL_RESULTS),
})
const restoredExerciseSchema = z.object({
  topicId: z.string(),
  testId: z.string(),
  revision: z.number().int(),
})
const changedTopicVisibilitySchema = z.object({
  topicId: z.string(),
  visibility: z.enum(LEARNING_TEST_VISIBILITY),
  accessRevision: z.number().int().nonnegative(),
})
const deletedTopicSchema = z.object({
  topicId: z.string(),
  deletedAt: z.string().datetime(),
  detachedExerciseCount: z.number().int().nonnegative(),
  deletedExerciseCount: z.number().int().nonnegative(),
})
const copySourcesPageSchema = z.object({
  items: z.array(
    z.object({
      testId: z.string(),
      snapshot: z.enum(['DRAFT', 'PUBLISHED']),
      revision: z.number().int().nonnegative(),
      title: z.string(),
      description: z.string(),
      englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
      isOwnedByActor: z.boolean(),
    })
  ),
  totalCount: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
})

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
      z.object({
        learningTopicDraft: z.object({
          topicId: z.string(),
          revision: z.number().int(),
          accessRevision: z.number().int(),
          content: z.unknown(),
          exercises: z.array(
            z.object({
              testId: z.string(),
              title: z.string().nullable(),
              draftPosition: z.number().int().nullable(),
              publishedPosition: z.number().int().nullable(),
              status: z.enum(TOPIC_EXERCISE_STATUSES),
            })
          ),
        }),
      })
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
