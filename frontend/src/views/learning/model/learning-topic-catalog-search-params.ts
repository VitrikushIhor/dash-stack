import { parseAsInteger, parseAsString, parseAsStringEnum } from 'nuqs/server'
import { LEARNING_ENGLISH_LEVELS } from './learning-english-level'

export const TOPIC_CATALOG_NO_LEVEL = 'NONE'

export const TOPIC_CATALOG_LEVEL_FILTERS = [
  ...LEARNING_ENGLISH_LEVELS,
  TOPIC_CATALOG_NO_LEVEL,
] as const

export const TOPIC_CATALOG_SORT = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const

export const TOPIC_CATALOG_SORTS = Object.values(TOPIC_CATALOG_SORT)

export const TOPIC_CATALOG_PAGING = {
  FIRST_PAGE: 1,
  PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
} as const

export type LearningTopicCatalogEnglishLevel =
  (typeof TOPIC_CATALOG_LEVEL_FILTERS)[number]
export type LearningTopicCatalogSort =
  (typeof TOPIC_CATALOG_SORT)[keyof typeof TOPIC_CATALOG_SORT]

export type LearningTopicCatalogFilters = {
  search: string
  englishLevel: LearningTopicCatalogEnglishLevel | null
  sort: LearningTopicCatalogSort
  page: number
}

export const learningTopicCatalogSearchParams = {
  search: parseAsString.withDefault(''),
  englishLevel: parseAsStringEnum([...TOPIC_CATALOG_LEVEL_FILTERS]),
  sort: parseAsStringEnum(TOPIC_CATALOG_SORTS).withDefault(
    TOPIC_CATALOG_SORT.NEWEST
  ),
  page: parseAsInteger.withDefault(TOPIC_CATALOG_PAGING.FIRST_PAGE),
}
