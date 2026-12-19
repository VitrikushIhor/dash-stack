/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] }
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never }
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core'
export type LearningPlatformRole = 'MODERATOR' | 'PLATFORM_ADMIN' | 'SENIOR_MODERATOR'

export type LearningTestVisibility = 'PRIVATE' | 'PUBLIC' | 'UNLISTED'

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
export const MyLearningPlatformRoleDocument = new TypedDocumentString(`
    query MyLearningPlatformRole {
  myLearningPlatformRole
}
    `) as unknown as TypedDocumentString<
  MyLearningPlatformRoleQuery,
  MyLearningPlatformRoleQueryVariables
>
