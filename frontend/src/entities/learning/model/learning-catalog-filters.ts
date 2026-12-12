import { LEARNING_ENGLISH_LEVELS } from './learning-english-level'

export const CATALOG_NO_LEVEL = 'NONE'

export const CATALOG_LEVEL_FILTERS = [
  ...LEARNING_ENGLISH_LEVELS,
  CATALOG_NO_LEVEL,
] as const

export const CATALOG_SORT = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const

export const CATALOG_SORTS = Object.values(CATALOG_SORT)

export const CATALOG_PAGING = {
  FIRST_PAGE: 1,
  PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
} as const

export type LearningCatalogEnglishLevel = (typeof CATALOG_LEVEL_FILTERS)[number]
export type LearningCatalogSort =
  (typeof CATALOG_SORT)[keyof typeof CATALOG_SORT]

export type LearningCatalogFilters = {
  search: string
  englishLevel: LearningCatalogEnglishLevel | null
  sort: LearningCatalogSort
  page: number
}

export type LearningOwnedLibraryFilters = {
  page: number
}

// The largest page whose offset is still a safe integer for the backend.
const LAST_SAFE_PAGE =
  Math.floor(Number.MAX_SAFE_INTEGER / CATALOG_PAGING.PAGE_SIZE) +
  CATALOG_PAGING.FIRST_PAGE

export function clampOwnedLibraryPage(page: number): number {
  if (!Number.isSafeInteger(page)) return CATALOG_PAGING.FIRST_PAGE
  return Math.min(Math.max(CATALOG_PAGING.FIRST_PAGE, page), LAST_SAFE_PAGE)
}
