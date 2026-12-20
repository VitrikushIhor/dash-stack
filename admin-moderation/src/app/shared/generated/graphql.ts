/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] }
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never }
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core'
export type LearningPlatformRole = 'MODERATOR' | 'PLATFORM_ADMIN' | 'SENIOR_MODERATOR'

export type LearningTestVisibility = 'PRIVATE' | 'PUBLIC' | 'UNLISTED'

export type PurgeLearningContentForModerationMutationVariables = Exact<{
  targetKind: string
  targetId: string
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type PurgeLearningContentForModerationMutation = {
  purgeLearningContent: {
    targetKind: string
    targetId: string
    purgedAt: string
    purgedTestCount: number
    deletedAttemptCount: number
  }
}

export type ReviewLearningTestForModerationQueryVariables = Exact<{
  testId: string
  reason?: string | null | undefined
}>

export type ReviewLearningTestForModerationQuery = {
  reviewLearningTest: {
    testId: string
    versionNumber: number
    visibility: LearningTestVisibility
    isRestricted: boolean
    content: unknown
  }
}

export type ReviewLearningTopicForModerationQueryVariables = Exact<{
  topicId: string
  reason?: string | null | undefined
}>

export type ReviewLearningTopicForModerationQuery = {
  reviewLearningTopic: {
    topicId: string
    versionNumber: number
    visibility: LearningTestVisibility
    isRestricted: boolean
    content: unknown
    exercises: Array<{
      testId: string
      versionNumber: number
      isRestricted: boolean
      content: unknown
    }>
  }
}

export type BlockLearningTestLineageForModerationMutationVariables = Exact<{
  testId: string
  expectedScopeRevision: number
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type BlockLearningTestLineageForModerationMutation = {
  blockLearningTestLineage: {
    caseId: string
    affectedTestCount: number
    rootLineageId: string
    scopeRevision: number
  }
}

export type PreviewLineageBlockImpactForModerationQueryVariables = Exact<{
  testId: string
  first: number
  afterTestId?: string | null | undefined
  reason?: string | null | undefined
}>

export type PreviewLineageBlockImpactForModerationQuery = {
  previewLearningTestLineageBlockImpact: {
    totalTestCount: number
    blockedTestCount: number
    rootLineageId: string
    scopeRevision: number
    hasNextPage: boolean
    endCursor: string | null
    entries: Array<{
      testId: string
      title: string
      authorUserId: string | null
      visibility: LearningTestVisibility
      isRestricted: boolean
    }>
  }
}

export type ResolveLearningModerationCaseForModerationMutationVariables = Exact<{
  caseId: string
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type ResolveLearningModerationCaseForModerationMutation = {
  resolveLearningModerationCase: {
    caseId: string
    state: string
    closedAt: string
    evidenceExpiresAt: string
    liftedTestRestrictionCount: number
    liftedTopicRestrictionCount: number
  }
}

export type ChangeLearningPlatformRoleForAdministrationMutationVariables = Exact<{
  targetUserId: string
  role: LearningPlatformRole
  expectedRevision?: number | null | undefined
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type ChangeLearningPlatformRoleForAdministrationMutation = {
  changeLearningPlatformRole: {
    targetUserId: string
    changed: boolean
    role: LearningPlatformRole | null
    revision: number | null
  }
}

export type LearningPlatformAuditEventsForAdministrationQueryVariables = Exact<{
  first: number
  after?: string | null | undefined
}>

export type LearningPlatformAuditEventsForAdministrationQuery = {
  learningPlatformAuditEvents: {
    hasNextPage: boolean
    endCursor: string | null
    events: Array<{
      id: string
      action: string
      actorKey: string
      targetKind: string
      targetId: string
      reason: string
      occurredAt: string
      expiresAt: string
      caseId: string | null
    }>
  }
}

export type LearningPlatformRoleAssignmentsForAdministrationQueryVariables = Exact<{
  first: number
  afterUserId?: string | null | undefined
}>

export type LearningPlatformRoleAssignmentsForAdministrationQuery = {
  learningPlatformRoleAssignments: {
    hasNextPage: boolean
    endCursor: string | null
    assignments: Array<{ userId: string; role: LearningPlatformRole; revision: number }>
  }
}

export type RevokeLearningPlatformRoleForAdministrationMutationVariables = Exact<{
  targetUserId: string
  expectedRevision: number
  reason: string
  confirmation: string
  idempotencyKey: string
}>

export type RevokeLearningPlatformRoleForAdministrationMutation = {
  revokeLearningPlatformRole: {
    targetUserId: string
    changed: boolean
    role: LearningPlatformRole | null
    revision: number | null
  }
}

export type MyLearningPlatformRoleQueryVariables = Exact<{ [key: string]: never }>

export type MyLearningPlatformRoleQuery = { myLearningPlatformRole: LearningPlatformRole | null }

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>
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

export const PurgeLearningContentForModerationDocument = new TypedDocumentString(`
    mutation PurgeLearningContentForModeration($targetKind: String!, $targetId: ID!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  purgeLearningContent(
    targetKind: $targetKind
    targetId: $targetId
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    targetKind
    targetId
    purgedAt
    purgedTestCount
    deletedAttemptCount
  }
}
    `) as unknown as TypedDocumentString<
  PurgeLearningContentForModerationMutation,
  PurgeLearningContentForModerationMutationVariables
>
export const ReviewLearningTestForModerationDocument = new TypedDocumentString(`
    query ReviewLearningTestForModeration($testId: ID!, $reason: String) {
  reviewLearningTest(testId: $testId, reason: $reason) {
    testId
    versionNumber
    visibility
    isRestricted
    content
  }
}
    `) as unknown as TypedDocumentString<
  ReviewLearningTestForModerationQuery,
  ReviewLearningTestForModerationQueryVariables
>
export const ReviewLearningTopicForModerationDocument = new TypedDocumentString(`
    query ReviewLearningTopicForModeration($topicId: ID!, $reason: String) {
  reviewLearningTopic(topicId: $topicId, reason: $reason) {
    topicId
    versionNumber
    visibility
    isRestricted
    content
    exercises {
      testId
      versionNumber
      isRestricted
      content
    }
  }
}
    `) as unknown as TypedDocumentString<
  ReviewLearningTopicForModerationQuery,
  ReviewLearningTopicForModerationQueryVariables
>
export const BlockLearningTestLineageForModerationDocument = new TypedDocumentString(`
    mutation BlockLearningTestLineageForModeration($testId: ID!, $expectedScopeRevision: Int!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  blockLearningTestLineage(
    testId: $testId
    expectedScopeRevision: $expectedScopeRevision
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    caseId
    affectedTestCount
    rootLineageId
    scopeRevision
  }
}
    `) as unknown as TypedDocumentString<
  BlockLearningTestLineageForModerationMutation,
  BlockLearningTestLineageForModerationMutationVariables
>
export const PreviewLineageBlockImpactForModerationDocument = new TypedDocumentString(`
    query PreviewLineageBlockImpactForModeration($testId: ID!, $first: Int!, $afterTestId: ID, $reason: String) {
  previewLearningTestLineageBlockImpact(
    testId: $testId
    first: $first
    afterTestId: $afterTestId
    reason: $reason
  ) {
    totalTestCount
    blockedTestCount
    rootLineageId
    scopeRevision
    hasNextPage
    endCursor
    entries {
      testId
      title
      authorUserId
      visibility
      isRestricted
    }
  }
}
    `) as unknown as TypedDocumentString<
  PreviewLineageBlockImpactForModerationQuery,
  PreviewLineageBlockImpactForModerationQueryVariables
>
export const ResolveLearningModerationCaseForModerationDocument = new TypedDocumentString(`
    mutation ResolveLearningModerationCaseForModeration($caseId: ID!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  resolveLearningModerationCase(
    caseId: $caseId
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    caseId
    state
    closedAt
    evidenceExpiresAt
    liftedTestRestrictionCount
    liftedTopicRestrictionCount
  }
}
    `) as unknown as TypedDocumentString<
  ResolveLearningModerationCaseForModerationMutation,
  ResolveLearningModerationCaseForModerationMutationVariables
>
export const ChangeLearningPlatformRoleForAdministrationDocument = new TypedDocumentString(`
    mutation ChangeLearningPlatformRoleForAdministration($targetUserId: ID!, $role: LearningPlatformRole!, $expectedRevision: Int, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  changeLearningPlatformRole(
    targetUserId: $targetUserId
    role: $role
    expectedRevision: $expectedRevision
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    targetUserId
    changed
    role
    revision
  }
}
    `) as unknown as TypedDocumentString<
  ChangeLearningPlatformRoleForAdministrationMutation,
  ChangeLearningPlatformRoleForAdministrationMutationVariables
>
export const LearningPlatformAuditEventsForAdministrationDocument = new TypedDocumentString(`
    query LearningPlatformAuditEventsForAdministration($first: Int!, $after: String) {
  learningPlatformAuditEvents(first: $first, after: $after) {
    hasNextPage
    endCursor
    events {
      id
      action
      actorKey
      targetKind
      targetId
      reason
      occurredAt
      expiresAt
      caseId
    }
  }
}
    `) as unknown as TypedDocumentString<
  LearningPlatformAuditEventsForAdministrationQuery,
  LearningPlatformAuditEventsForAdministrationQueryVariables
>
export const LearningPlatformRoleAssignmentsForAdministrationDocument = new TypedDocumentString(`
    query LearningPlatformRoleAssignmentsForAdministration($first: Int!, $afterUserId: ID) {
  learningPlatformRoleAssignments(first: $first, afterUserId: $afterUserId) {
    hasNextPage
    endCursor
    assignments {
      userId
      role
      revision
    }
  }
}
    `) as unknown as TypedDocumentString<
  LearningPlatformRoleAssignmentsForAdministrationQuery,
  LearningPlatformRoleAssignmentsForAdministrationQueryVariables
>
export const RevokeLearningPlatformRoleForAdministrationDocument = new TypedDocumentString(`
    mutation RevokeLearningPlatformRoleForAdministration($targetUserId: ID!, $expectedRevision: Int!, $reason: String!, $confirmation: String!, $idempotencyKey: String!) {
  revokeLearningPlatformRole(
    targetUserId: $targetUserId
    expectedRevision: $expectedRevision
    reason: $reason
    confirmation: $confirmation
    idempotencyKey: $idempotencyKey
  ) {
    targetUserId
    changed
    role
    revision
  }
}
    `) as unknown as TypedDocumentString<
  RevokeLearningPlatformRoleForAdministrationMutation,
  RevokeLearningPlatformRoleForAdministrationMutationVariables
>
export const MyLearningPlatformRoleDocument = new TypedDocumentString(`
    query MyLearningPlatformRole {
  myLearningPlatformRole
}
    `) as unknown as TypedDocumentString<
  MyLearningPlatformRoleQuery,
  MyLearningPlatformRoleQueryVariables
>
