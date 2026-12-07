import type { LearningOwnedTestLibraryFilters } from '../model/learning-owned-test-library-search-params'
import type { LearningTestCatalogFilters } from '../model/learning-test-catalog-search-params'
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
  draft: (actorId: string | null, testId: string) =>
    ['learning-test-draft', actorId, testId] as const,
  result: (actorId: string | null, attemptId: string) =>
    ['learning-test-result', actorId, attemptId] as const,
}
