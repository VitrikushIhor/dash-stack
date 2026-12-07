import { parseAsInteger, parseAsString, parseAsStringEnum } from 'nuqs/server'

export const learningEnglishLevels = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const

export const learningTopicCatalogEnglishLevels = [
  ...learningEnglishLevels,
  'NONE',
] as const

export const learningTopicCatalogSorts = [
  'NEWEST',
  'MOST_VIEWED',
  'TITLE',
] as const

export type LearningTopicCatalogEnglishLevel =
  (typeof learningTopicCatalogEnglishLevels)[number]
export type LearningTopicCatalogSort =
  (typeof learningTopicCatalogSorts)[number]

export type LearningTopicCatalogFilters = {
  search: string
  englishLevel: LearningTopicCatalogEnglishLevel | null
  sort: LearningTopicCatalogSort
  page: number
}

export const learningTopicCatalogSearchParams = {
  search: parseAsString.withDefault(''),
  englishLevel: parseAsStringEnum([...learningTopicCatalogEnglishLevels]),
  sort: parseAsStringEnum([...learningTopicCatalogSorts]).withDefault('NEWEST'),
  page: parseAsInteger.withDefault(1),
}
