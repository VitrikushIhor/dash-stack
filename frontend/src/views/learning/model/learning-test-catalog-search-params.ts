import { parseAsInteger, parseAsString, parseAsStringEnum } from 'nuqs/server'

export const learningEnglishLevels = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const

export const learningTestCatalogEnglishLevels = [
  ...learningEnglishLevels,
  'NONE',
] as const

export const learningTestCatalogSorts = [
  'NEWEST',
  'MOST_VIEWED',
  'TITLE',
] as const

export type LearningTestCatalogEnglishLevel =
  (typeof learningTestCatalogEnglishLevels)[number]
export type LearningTestCatalogSort = (typeof learningTestCatalogSorts)[number]

export type LearningTestCatalogFilters = {
  search: string
  englishLevel: LearningTestCatalogEnglishLevel | null
  sort: LearningTestCatalogSort
  page: number
}

export const learningTestCatalogSearchParams = {
  search: parseAsString.withDefault(''),
  englishLevel: parseAsStringEnum([...learningTestCatalogEnglishLevels]),
  sort: parseAsStringEnum([...learningTestCatalogSorts]).withDefault('NEWEST'),
  page: parseAsInteger.withDefault(1),
}
