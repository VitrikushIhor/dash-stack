import { ROUTES } from '@/shared/config'
import {
  CATALOG_LEVEL_FILTERS,
  CATALOG_SORTS,
  type LearningCatalogEnglishLevel,
  type LearningCatalogSort,
} from '@/entities/learning'

export const CATALOG_RESOURCE = {
  tests: {
    singular: 'test',
    label: 'Test',
    href: ROUTES.learningTest,
  },
  topics: {
    singular: 'topic',
    label: 'Topic',
    href: ROUTES.learningTopic,
  },
} as const

export type LearningCatalogResource = keyof typeof CATALOG_RESOURCE

export const ALL_LEVELS = 'ALL'

export const NO_LEVEL_LABEL = 'No level'

export const SORT_LABEL = {
  NEWEST: 'Newest',
  MOST_VIEWED: 'Most viewed',
  TITLE: 'Title',
} as const satisfies Record<LearningCatalogSort, string>

export function parseEnglishLevel(
  value: string
): LearningCatalogEnglishLevel | undefined {
  return CATALOG_LEVEL_FILTERS.find((level) => level === value)
}

export function parseSort(value: string): LearningCatalogSort | undefined {
  return CATALOG_SORTS.find((sort) => sort === value)
}
