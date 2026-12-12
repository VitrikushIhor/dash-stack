import { parseAsInteger } from 'nuqs/server'
import { CATALOG_PAGING } from './learning-catalog-search-params'

export type LearningOwnedTestLibraryFilters = {
  page: number
}

// The largest page whose offset is still a safe integer for the backend.
const LAST_SAFE_PAGE =
  Math.floor(Number.MAX_SAFE_INTEGER / CATALOG_PAGING.PAGE_SIZE) +
  CATALOG_PAGING.FIRST_PAGE

export function clampOwnedTestLibraryPage(page: number): number {
  if (!Number.isSafeInteger(page)) return CATALOG_PAGING.FIRST_PAGE
  return Math.min(Math.max(CATALOG_PAGING.FIRST_PAGE, page), LAST_SAFE_PAGE)
}

export const learningOwnedTestLibrarySearchParams = {
  page: parseAsInteger.withDefault(CATALOG_PAGING.FIRST_PAGE),
}
