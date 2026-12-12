import { type LearningTestCopySourcesQueryVariables } from '@/shared/api/learning-graphql'
import type { LearningCatalogFilters } from '../model/learning-catalog-search-params'
import type { LearningOwnedLibraryFilters } from '../model/learning-owned-library-search-params'

export const learningQueryKeys = {
  topicCatalog: (filters: LearningCatalogFilters) =>
    ['learning-topic-catalog', filters] as const,
  topicDraft: (actorId: string | null, topicId: string) =>
    ['learning-topic-draft', actorId, topicId] as const,
  copySources: (
    actorId: string | null,
    filters: LearningTestCopySourcesQueryVariables
  ) => ['learning-test-copy-sources', actorId, filters] as const,
  copySourcesPrefix: () => ['learning-test-copy-sources'] as const,
  testCatalog: (filters: LearningCatalogFilters) =>
    ['learning-test-catalog', filters] as const,
  ownedTestLibrary: (actorId: string, filters: LearningOwnedLibraryFilters) =>
    ['learning-owned-test-library', actorId, filters] as const,
  ownedTestLibraryPrefix: () => ['learning-owned-test-library'] as const,
  ownedTopicLibrary: (actorId: string, filters: LearningOwnedLibraryFilters) =>
    ['learning-owned-topic-library', actorId, filters] as const,
  draft: (actorId: string | null, testId: string) =>
    ['learning-test-draft', actorId, testId] as const,
  result: (actorId: string | null, attemptId: string) =>
    ['learning-test-result', actorId, attemptId] as const,
}
