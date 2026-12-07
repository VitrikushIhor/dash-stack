import type { LearningOwnedTestLibraryFilters } from '../model/learning-owned-test-library-search-params'
import type { LearningTestCatalogFilters } from '../model/learning-test-catalog-search-params'
import type { LearningTestCopySourceFilters } from '../model/learning-test-copy-source-search-params'
import type { LearningTopicCatalogFilters } from '../model/learning-topic-catalog-search-params'

export const learningQueryKeys = {
  topicCatalog: (filters: LearningTopicCatalogFilters) =>
    ['learning-topic-catalog', filters] as const,
  testCatalog: (filters: LearningTestCatalogFilters) =>
    ['learning-test-catalog', filters] as const,
  ownedTestLibrary: (
    actorId: string,
    filters: LearningOwnedTestLibraryFilters
  ) => ['learning-owned-test-library', actorId, filters] as const,
  ownedTestLibraryForActor: (actorId: string) =>
    ['learning-owned-test-library', actorId] as const,
  testCopySources: (actorId: string, filters: LearningTestCopySourceFilters) =>
    ['learning-test-copy-sources', actorId, filters] as const,
  testCopySourcesForActor: (actorId: string) =>
    ['learning-test-copy-sources', actorId] as const,
  topicDraft: (actorId: string | null, topicId: string) =>
    ['learning-topic-draft', actorId, topicId] as const,
  draft: (actorId: string | null, testId: string) =>
    ['learning-test-draft', actorId, testId] as const,
  result: (actorId: string | null, attemptId: string) =>
    ['learning-test-result', actorId, attemptId] as const,
}
