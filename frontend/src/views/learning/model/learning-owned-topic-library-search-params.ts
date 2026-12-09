import { parseAsInteger } from 'nuqs/server'

export type LearningOwnedTopicLibraryFilters = { page: number }

export const learningOwnedTopicLibrarySearchParams = {
  page: parseAsInteger.withDefault(1),
}
