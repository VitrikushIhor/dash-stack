import { parseAsInteger } from 'nuqs/server'

export type LearningOwnedTestLibraryFilters = {
  page: number
}

export const learningOwnedTestLibrarySearchParams = {
  page: parseAsInteger.withDefault(1),
}
