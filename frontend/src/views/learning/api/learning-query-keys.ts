import type { LearningTestCopySourcesQueryVariables } from './generated/graphql'

export const learningQueryKeys = {
  platformRoleAssignments: (actorId: string) =>
    ['learning-platform-role-assignments', actorId] as const,
  ownedTopics: (actorId: string, page: number) =>
    ['learning-owned-topics', actorId, page] as const,
  topicDraft: (actorId: string | null, topicId: string) =>
    ['learning-topic-draft', actorId, topicId] as const,
  copySources: (
    actorId: string | null,
    filters: LearningTestCopySourcesQueryVariables
  ) => ['learning-test-copy-sources', actorId, filters] as const,
  copySourcesPrefix: () => ['learning-test-copy-sources'] as const,
  draft: (actorId: string | null, testId: string) =>
    ['learning-test-draft', actorId, testId] as const,
  result: (actorId: string | null, attemptId: string) =>
    ['learning-test-result', actorId, attemptId] as const,
}
