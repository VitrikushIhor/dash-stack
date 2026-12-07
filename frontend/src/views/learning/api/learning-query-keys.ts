import type { LearningTopicCatalogFilters } from '../model/learning-topic-catalog-search-params'

export const learningQueryKeys = {
  topicCatalog: (filters: LearningTopicCatalogFilters) =>
    ['learning-topic-catalog', filters] as const,
  draft: (actorId: string | null, testId: string) =>
    ['learning-test-draft', actorId, testId] as const,
  result: (actorId: string | null, attemptId: string) =>
    ['learning-test-result', actorId, attemptId] as const,
}
