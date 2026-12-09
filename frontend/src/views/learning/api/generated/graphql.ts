import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core'

/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] }
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never
    }

export type LearningPlatformRole =
  'MODERATOR' | 'PLATFORM_ADMIN' | 'SENIOR_MODERATOR'

export type LearningTestCopySnapshot = 'DRAFT' | 'PUBLISHED'

export type LearningTestCopySourceEnglishLevelFilter =
  'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'NONE'

export type LearningTestCopySourceSort = 'MOST_VIEWED' | 'NEWEST' | 'TITLE'

export type LearningTestVisibility = 'PRIVATE' | 'PUBLIC' | 'UNLISTED'

export type LearningTopicDeletionChoice = 'DELETE' | 'KEEP_PRIVATE'

export type LearningTopicDraftExerciseStatus =
  'AVAILABLE' | 'DELETED' | 'RESTRICTED'

export type LearningTopicExerciseRemovalChoice = 'DELETE' | 'KEEP_PRIVATE'

export type LearningTopicExerciseRemovalResult =
  'DELETED' | 'KEPT_PRIVATE' | 'REMOVED_FROM_DRAFT'

export type LearningTopicVisibility = 'PRIVATE' | 'PUBLIC' | 'UNLISTED'

export type CreateLearningTestMutationVariables = Exact<{
  [key: string]: never
}>

export type CreateLearningTestMutation = {
  createLearningTest: { testId: string; revision: number }
}

export type LearningTestDraftQueryVariables = Exact<{
  testId: string
}>

export type LearningTestDraftQuery = {
  learningTestDraft: {
    testId: string
    revision: number
    accessRevision: number
    topicId: string | null
    content: unknown
  }
}

export type SaveLearningTestDraftMutationVariables = Exact<{
  testId: string
  expectedRevision: number
  content: unknown
}>

export type SaveLearningTestDraftMutation = {
  saveLearningTestDraft: { testId: string; revision: number }
}

export type IssueLearningTestPublicationTicketMutationVariables = Exact<{
  testId: string
  expectedRevision: number
}>

export type IssueLearningTestPublicationTicketMutation = {
  issueLearningTestPublicationTicket: { ticket: string }
}

export type PublishLearningTestMutationVariables = Exact<{
  testId: string
  expectedRevision: number
  ticket: string
}>

export type PublishLearningTestMutation = {
  publishLearningTest: { testId: string; versionNumber: number }
}

export type IssueLearningTestVisibilityTicketMutationVariables = Exact<{
  testId: string
  expectedAccessRevision: number
  visibility: LearningTestVisibility
}>

export type IssueLearningTestVisibilityTicketMutation = {
  issueLearningTestVisibilityTicket: { ticket: string }
}

export type ChangeLearningTestVisibilityMutationVariables = Exact<{
  testId: string
  expectedAccessRevision: number
  visibility: LearningTestVisibility
  ticket: string
}>

export type ChangeLearningTestVisibilityMutation = {
  changeLearningTestVisibility: {
    testId: string
    visibility: LearningTestVisibility
    accessRevision: number
  }
}

export type LearningOwnedTopicsQueryVariables = Exact<{
  page: number
  pageSize: number
}>

export type LearningOwnedTopicsQuery = {
  learningOwnedTopics: {
    totalCount: number
    page: number
    pageSize: number
    items: Array<{
      topicId: string
      title: string
      description: string
      englishLevel: string | null
      visibility: LearningTopicVisibility
      publishedAt: string | null
      updatedAt: string
      pageOpenCount: number
    }>
  }
}

export type LearningPlatformRoleAssignmentsQueryVariables = Exact<{
  first: number
  afterUserId?: string | null | undefined
}>

export type LearningPlatformRoleAssignmentsQuery = {
  learningPlatformRoleAssignments: {
    endCursor: string | null
    hasNextPage: boolean
    assignments: Array<{
      userId: string
      role: LearningPlatformRole
      revision: number
    }>
  }
}

export type ChangeLearningPlatformRoleMutationVariables = Exact<{
  targetUserId: string
  role: LearningPlatformRole
  expectedRevision?: number | null | undefined
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type ChangeLearningPlatformRoleMutation = {
  changeLearningPlatformRole: {
    targetUserId: string
    role: LearningPlatformRole | null
    revision: number | null
    changed: boolean
  }
}

export type RevokeLearningPlatformRoleMutationVariables = Exact<{
  targetUserId: string
  expectedRevision: number
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type RevokeLearningPlatformRoleMutation = {
  revokeLearningPlatformRole: {
    targetUserId: string
    role: LearningPlatformRole | null
    revision: number | null
    changed: boolean
  }
}

export type IssueLearningTestOpeningTicketMutationVariables = Exact<{
  testId: string
}>

export type IssueLearningTestOpeningTicketMutation = {
  issueLearningTestOpeningTicket: { ticket: string }
}

export type OpenLearningTestMutationVariables = Exact<{
  testId: string
  ticket: string
}>

export type OpenLearningTestMutation = {
  openLearningTest: {
    openingId: string
    openingCapability: string | null
    expiresAt: string
    content: unknown
    sourceAttribution: { displayName: string; avatarKey: string | null }
  }
}

export type IssueLearningTestSubmissionTicketMutationVariables = Exact<{
  openingId: string
  answers: unknown
}>

export type IssueLearningTestSubmissionTicketMutation = {
  issueLearningTestSubmissionTicket: { ticket: string }
}

export type SubmitLearningTestMutationVariables = Exact<{
  openingId: string
  ticket: string
  answers: unknown
  openingCapability?: string | null | undefined
}>

export type SubmitLearningTestMutation = {
  submitLearningTest: {
    attemptId: string
    resultCapability: string | null
    submittedAt: string
    expiresAt: string
    content: unknown
    score: unknown
    questions: unknown
  }
}

export type LearningTestResultMutationVariables = Exact<{
  attemptId: string
  resultCapability?: string | null | undefined
}>

export type LearningTestResultMutation = {
  learningTestResult: {
    attemptId: string
    resultCapability: string | null
    submittedAt: string
    expiresAt: string
    content: unknown
    score: unknown
    questions: unknown
  }
}

export type LatestLearningTestResultQueryVariables = Exact<{
  testId: string
}>

export type LatestLearningTestResultQuery = {
  latestLearningTestResult: {
    attemptId: string
    resultCapability: string | null
    submittedAt: string
    expiresAt: string
    content: unknown
    score: unknown
    questions: unknown
  } | null
}

export type CreateLearningTopicMutationVariables = Exact<{
  operationId: string
}>

export type CreateLearningTopicMutation = {
  createLearningTopic: { topicId: string; revision: number }
}

export type LearningTopicDraftQueryVariables = Exact<{
  topicId: string
}>

export type LearningTopicDraftQuery = {
  learningTopicDraft: {
    topicId: string
    revision: number
    accessRevision: number
    content: unknown
    exercises: Array<{
      testId: string
      title: string | null
      draftPosition: number | null
      publishedPosition: number | null
      status: LearningTopicDraftExerciseStatus
    }>
  }
}

export type SaveLearningTopicDraftMutationVariables = Exact<{
  topicId: string
  expectedRevision: number
  content: unknown
  exerciseOrder: Array<string> | string
}>

export type SaveLearningTopicDraftMutation = {
  saveLearningTopicDraft: { topicId: string; revision: number }
}

export type CopyLearningTestToTopicMutationVariables = Exact<{
  topicId: string
  sourceTestId: string
  sourceSnapshot: LearningTestCopySnapshot
  expectedSourceRevision: number
  expectedTopicRevision: number
  operationId: string
}>

export type CopyLearningTestToTopicMutation = {
  copyLearningTestToTopic: { topicId: string; testId: string; revision: number }
}

export type IssueLearningTopicPublicationTicketMutationVariables = Exact<{
  topicId: string
  expectedRevision: number
}>

export type IssueLearningTopicPublicationTicketMutation = {
  issueLearningTopicPublicationTicket: {
    ticket: string
    admissionDeadline: number
  }
}

export type PublishLearningTopicMutationVariables = Exact<{
  topicId: string
  expectedRevision: number
  ticket: string
}>

export type PublishLearningTopicMutation = {
  publishLearningTopic: { topicId: string; versionNumber: number }
}

export type RemoveLearningTopicExerciseMutationVariables = Exact<{
  topicId: string
  testId: string
  expectedRevision: number
  choice: LearningTopicExerciseRemovalChoice
  operationId: string
}>

export type RemoveLearningTopicExerciseMutation = {
  removeLearningTopicExercise: {
    topicId: string
    testId: string
    revision: number
    result: LearningTopicExerciseRemovalResult
  }
}

export type RestoreLearningTopicExerciseMutationVariables = Exact<{
  topicId: string
  testId: string
  expectedRevision: number
  operationId: string
}>

export type RestoreLearningTopicExerciseMutation = {
  restoreLearningTopicExercise: {
    topicId: string
    testId: string
    revision: number
  }
}

export type LearningTestCopySourcesQueryVariables = Exact<{
  search: string
  englishLevel?: LearningTestCopySourceEnglishLevelFilter | null | undefined
  sort: LearningTestCopySourceSort
  page: number
  pageSize: number
}>

export type LearningTestCopySourcesQuery = {
  learningTestCopySources: {
    totalCount: number
    page: number
    pageSize: number
    items: Array<{
      testId: string
      snapshot: LearningTestCopySnapshot
      revision: number
      title: string
      description: string
      englishLevel: string | null
      isOwnedByActor: boolean
    }>
  }
}

export type DeleteLearningTopicMutationVariables = Exact<{
  topicId: string
  expectedRevision: number
  choice: LearningTopicDeletionChoice
  operationId: string
}>

export type DeleteLearningTopicMutation = {
  deleteLearningTopic: {
    topicId: string
    deletedAt: string
    detachedExerciseCount: number
    deletedExerciseCount: number
  }
}

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<
    DocumentTypeDecoration<TResult, TVariables>['__apiType']
  >
  private value: string
  public __meta__?: Record<string, unknown> | undefined

  constructor(value: string, __meta__?: Record<string, unknown> | undefined) {
    super(value)
    this.value = value
    this.__meta__ = __meta__
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value
  }
}

export const CreateLearningTestDocument = new TypedDocumentString(`
    mutation CreateLearningTest {
  createLearningTest {
    testId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  CreateLearningTestMutation,
  CreateLearningTestMutationVariables
>
export const LearningTestDraftDocument = new TypedDocumentString(`
    query LearningTestDraft($testId: ID!) {
  learningTestDraft(testId: $testId) {
    testId
    revision
    accessRevision
    topicId
    content
  }
}
    `) as unknown as TypedDocumentString<
  LearningTestDraftQuery,
  LearningTestDraftQueryVariables
>
export const SaveLearningTestDraftDocument = new TypedDocumentString(`
    mutation SaveLearningTestDraft($testId: ID!, $expectedRevision: Int!, $content: LearningJSON!) {
  saveLearningTestDraft(
    testId: $testId
    expectedRevision: $expectedRevision
    content: $content
  ) {
    testId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  SaveLearningTestDraftMutation,
  SaveLearningTestDraftMutationVariables
>
export const IssueLearningTestPublicationTicketDocument =
  new TypedDocumentString(`
    mutation IssueLearningTestPublicationTicket($testId: ID!, $expectedRevision: Int!) {
  issueLearningTestPublicationTicket(
    testId: $testId
    expectedRevision: $expectedRevision
  ) {
    ticket
  }
}
    `) as unknown as TypedDocumentString<
    IssueLearningTestPublicationTicketMutation,
    IssueLearningTestPublicationTicketMutationVariables
  >
export const PublishLearningTestDocument = new TypedDocumentString(`
    mutation PublishLearningTest($testId: ID!, $expectedRevision: Int!, $ticket: String!) {
  publishLearningTest(
    testId: $testId
    expectedRevision: $expectedRevision
    ticket: $ticket
  ) {
    testId
    versionNumber
  }
}
    `) as unknown as TypedDocumentString<
  PublishLearningTestMutation,
  PublishLearningTestMutationVariables
>
export const IssueLearningTestVisibilityTicketDocument =
  new TypedDocumentString(`
    mutation IssueLearningTestVisibilityTicket($testId: ID!, $expectedAccessRevision: Int!, $visibility: LearningTestVisibility!) {
  issueLearningTestVisibilityTicket(
    testId: $testId
    expectedAccessRevision: $expectedAccessRevision
    visibility: $visibility
  ) {
    ticket
  }
}
    `) as unknown as TypedDocumentString<
    IssueLearningTestVisibilityTicketMutation,
    IssueLearningTestVisibilityTicketMutationVariables
  >
export const ChangeLearningTestVisibilityDocument = new TypedDocumentString(`
    mutation ChangeLearningTestVisibility($testId: ID!, $expectedAccessRevision: Int!, $visibility: LearningTestVisibility!, $ticket: String!) {
  changeLearningTestVisibility(
    testId: $testId
    expectedAccessRevision: $expectedAccessRevision
    visibility: $visibility
    ticket: $ticket
  ) {
    testId
    visibility
    accessRevision
  }
}
    `) as unknown as TypedDocumentString<
  ChangeLearningTestVisibilityMutation,
  ChangeLearningTestVisibilityMutationVariables
>
export const LearningOwnedTopicsDocument = new TypedDocumentString(`
    query LearningOwnedTopics($page: Int!, $pageSize: Int!) {
  learningOwnedTopics(page: $page, pageSize: $pageSize) {
    items {
      topicId
      title
      description
      englishLevel
      visibility
      publishedAt
      updatedAt
      pageOpenCount
    }
    totalCount
    page
    pageSize
  }
}
    `) as unknown as TypedDocumentString<
  LearningOwnedTopicsQuery,
  LearningOwnedTopicsQueryVariables
>
export const LearningPlatformRoleAssignmentsDocument = new TypedDocumentString(`
    query LearningPlatformRoleAssignments($first: Int!, $afterUserId: ID) {
  learningPlatformRoleAssignments(first: $first, afterUserId: $afterUserId) {
    assignments {
      userId
      role
      revision
    }
    endCursor
    hasNextPage
  }
}
    `) as unknown as TypedDocumentString<
  LearningPlatformRoleAssignmentsQuery,
  LearningPlatformRoleAssignmentsQueryVariables
>
export const ChangeLearningPlatformRoleDocument = new TypedDocumentString(`
    mutation ChangeLearningPlatformRole($targetUserId: ID!, $role: LearningPlatformRole!, $expectedRevision: Int, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  changeLearningPlatformRole(
    targetUserId: $targetUserId
    role: $role
    expectedRevision: $expectedRevision
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    targetUserId
    role
    revision
    changed
  }
}
    `) as unknown as TypedDocumentString<
  ChangeLearningPlatformRoleMutation,
  ChangeLearningPlatformRoleMutationVariables
>
export const RevokeLearningPlatformRoleDocument = new TypedDocumentString(`
    mutation RevokeLearningPlatformRole($targetUserId: ID!, $expectedRevision: Int!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  revokeLearningPlatformRole(
    targetUserId: $targetUserId
    expectedRevision: $expectedRevision
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    targetUserId
    role
    revision
    changed
  }
}
    `) as unknown as TypedDocumentString<
  RevokeLearningPlatformRoleMutation,
  RevokeLearningPlatformRoleMutationVariables
>
export const IssueLearningTestOpeningTicketDocument = new TypedDocumentString(`
    mutation IssueLearningTestOpeningTicket($testId: ID!) {
  issueLearningTestOpeningTicket(testId: $testId) {
    ticket
  }
}
    `) as unknown as TypedDocumentString<
  IssueLearningTestOpeningTicketMutation,
  IssueLearningTestOpeningTicketMutationVariables
>
export const OpenLearningTestDocument = new TypedDocumentString(`
    mutation OpenLearningTest($testId: ID!, $ticket: String!) {
  openLearningTest(testId: $testId, ticket: $ticket) {
    openingId
    openingCapability
    expiresAt
    sourceAttribution {
      displayName
      avatarKey
    }
    content
  }
}
    `) as unknown as TypedDocumentString<
  OpenLearningTestMutation,
  OpenLearningTestMutationVariables
>
export const IssueLearningTestSubmissionTicketDocument =
  new TypedDocumentString(`
    mutation IssueLearningTestSubmissionTicket($openingId: ID!, $answers: LearningJSON!) {
  issueLearningTestSubmissionTicket(openingId: $openingId, answers: $answers) {
    ticket
  }
}
    `) as unknown as TypedDocumentString<
    IssueLearningTestSubmissionTicketMutation,
    IssueLearningTestSubmissionTicketMutationVariables
  >
export const SubmitLearningTestDocument = new TypedDocumentString(`
    mutation SubmitLearningTest($openingId: ID!, $ticket: String!, $answers: LearningJSON!, $openingCapability: String) {
  submitLearningTest(
    openingId: $openingId
    ticket: $ticket
    answers: $answers
    openingCapability: $openingCapability
  ) {
    attemptId
    resultCapability
    submittedAt
    expiresAt
    content
    score
    questions
  }
}
    `) as unknown as TypedDocumentString<
  SubmitLearningTestMutation,
  SubmitLearningTestMutationVariables
>
export const LearningTestResultDocument = new TypedDocumentString(`
    mutation LearningTestResult($attemptId: ID!, $resultCapability: String) {
  learningTestResult(attemptId: $attemptId, resultCapability: $resultCapability) {
    attemptId
    resultCapability
    submittedAt
    expiresAt
    content
    score
    questions
  }
}
    `) as unknown as TypedDocumentString<
  LearningTestResultMutation,
  LearningTestResultMutationVariables
>
export const LatestLearningTestResultDocument = new TypedDocumentString(`
    query LatestLearningTestResult($testId: ID!) {
  latestLearningTestResult(testId: $testId) {
    attemptId
    resultCapability
    submittedAt
    expiresAt
    content
    score
    questions
  }
}
    `) as unknown as TypedDocumentString<
  LatestLearningTestResultQuery,
  LatestLearningTestResultQueryVariables
>
export const CreateLearningTopicDocument = new TypedDocumentString(`
    mutation CreateLearningTopic($operationId: String!) {
  createLearningTopic(operationId: $operationId) {
    topicId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  CreateLearningTopicMutation,
  CreateLearningTopicMutationVariables
>
export const LearningTopicDraftDocument = new TypedDocumentString(`
    query LearningTopicDraft($topicId: ID!) {
  learningTopicDraft(topicId: $topicId) {
    topicId
    revision
    accessRevision
    content
    exercises {
      testId
      title
      draftPosition
      publishedPosition
      status
    }
  }
}
    `) as unknown as TypedDocumentString<
  LearningTopicDraftQuery,
  LearningTopicDraftQueryVariables
>
export const SaveLearningTopicDraftDocument = new TypedDocumentString(`
    mutation SaveLearningTopicDraft($topicId: ID!, $expectedRevision: Int!, $content: LearningJSON!, $exerciseOrder: [ID!]!) {
  saveLearningTopicDraft(
    topicId: $topicId
    expectedRevision: $expectedRevision
    content: $content
    exerciseOrder: $exerciseOrder
  ) {
    topicId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  SaveLearningTopicDraftMutation,
  SaveLearningTopicDraftMutationVariables
>
export const CopyLearningTestToTopicDocument = new TypedDocumentString(`
    mutation CopyLearningTestToTopic($topicId: ID!, $sourceTestId: ID!, $sourceSnapshot: LearningTestCopySnapshot!, $expectedSourceRevision: Int!, $expectedTopicRevision: Int!, $operationId: String!) {
  copyLearningTestToTopic(
    topicId: $topicId
    sourceTestId: $sourceTestId
    sourceSnapshot: $sourceSnapshot
    expectedSourceRevision: $expectedSourceRevision
    expectedTopicRevision: $expectedTopicRevision
    operationId: $operationId
  ) {
    topicId
    testId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  CopyLearningTestToTopicMutation,
  CopyLearningTestToTopicMutationVariables
>
export const IssueLearningTopicPublicationTicketDocument =
  new TypedDocumentString(`
    mutation IssueLearningTopicPublicationTicket($topicId: ID!, $expectedRevision: Int!) {
  issueLearningTopicPublicationTicket(
    topicId: $topicId
    expectedRevision: $expectedRevision
  ) {
    ticket
    admissionDeadline
  }
}
    `) as unknown as TypedDocumentString<
    IssueLearningTopicPublicationTicketMutation,
    IssueLearningTopicPublicationTicketMutationVariables
  >
export const PublishLearningTopicDocument = new TypedDocumentString(`
    mutation PublishLearningTopic($topicId: ID!, $expectedRevision: Int!, $ticket: String!) {
  publishLearningTopic(
    topicId: $topicId
    expectedRevision: $expectedRevision
    ticket: $ticket
  ) {
    topicId
    versionNumber
  }
}
    `) as unknown as TypedDocumentString<
  PublishLearningTopicMutation,
  PublishLearningTopicMutationVariables
>
export const RemoveLearningTopicExerciseDocument = new TypedDocumentString(`
    mutation RemoveLearningTopicExercise($topicId: ID!, $testId: ID!, $expectedRevision: Int!, $choice: LearningTopicExerciseRemovalChoice!, $operationId: String!) {
  removeLearningTopicExercise(
    topicId: $topicId
    testId: $testId
    expectedRevision: $expectedRevision
    choice: $choice
    operationId: $operationId
  ) {
    topicId
    testId
    revision
    result
  }
}
    `) as unknown as TypedDocumentString<
  RemoveLearningTopicExerciseMutation,
  RemoveLearningTopicExerciseMutationVariables
>
export const RestoreLearningTopicExerciseDocument = new TypedDocumentString(`
    mutation RestoreLearningTopicExercise($topicId: ID!, $testId: ID!, $expectedRevision: Int!, $operationId: String!) {
  restoreLearningTopicExercise(
    topicId: $topicId
    testId: $testId
    expectedRevision: $expectedRevision
    operationId: $operationId
  ) {
    topicId
    testId
    revision
  }
}
    `) as unknown as TypedDocumentString<
  RestoreLearningTopicExerciseMutation,
  RestoreLearningTopicExerciseMutationVariables
>
export const LearningTestCopySourcesDocument = new TypedDocumentString(`
    query LearningTestCopySources($search: String!, $englishLevel: LearningTestCopySourceEnglishLevelFilter, $sort: LearningTestCopySourceSort!, $page: Int!, $pageSize: Int!) {
  learningTestCopySources(
    search: $search
    englishLevel: $englishLevel
    sort: $sort
    page: $page
    pageSize: $pageSize
  ) {
    items {
      testId
      snapshot
      revision
      title
      description
      englishLevel
      isOwnedByActor
    }
    totalCount
    page
    pageSize
  }
}
    `) as unknown as TypedDocumentString<
  LearningTestCopySourcesQuery,
  LearningTestCopySourcesQueryVariables
>
export const DeleteLearningTopicDocument = new TypedDocumentString(`
    mutation DeleteLearningTopic($topicId: ID!, $expectedRevision: Int!, $choice: LearningTopicDeletionChoice!, $operationId: String!) {
  deleteLearningTopic(
    topicId: $topicId
    expectedRevision: $expectedRevision
    choice: $choice
    operationId: $operationId
  ) {
    topicId
    deletedAt
    detachedExerciseCount
    deletedExerciseCount
  }
}
    `) as unknown as TypedDocumentString<
  DeleteLearningTopicMutation,
  DeleteLearningTopicMutationVariables
>
