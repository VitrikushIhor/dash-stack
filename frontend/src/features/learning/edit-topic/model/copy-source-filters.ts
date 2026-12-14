import {
  CATALOG_LEVEL_FILTERS,
  CATALOG_NO_LEVEL,
  CATALOG_SORT,
  CATALOG_SORTS,
  type LearningCatalogEnglishLevel,
  type LearningCatalogSort,
} from '@/entities/learning'

export const ALL_LEVELS = 'ALL'
export type CopySourceLevelFilter =
  LearningCatalogEnglishLevel | typeof ALL_LEVELS

export const DEFAULT_SORT: LearningCatalogSort = CATALOG_SORT.NEWEST

export const LEVEL_OPTIONS: readonly {
  value: CopySourceLevelFilter
  label: string
}[] = [
  { value: ALL_LEVELS, label: 'All levels' },
  ...CATALOG_LEVEL_FILTERS.map((level) => ({
    value: level,
    label: level === CATALOG_NO_LEVEL ? 'No level' : level,
  })),
]

const SORT_LABELS: Record<LearningCatalogSort, string> = {
  NEWEST: 'Newest',
  MOST_VIEWED: 'Most viewed',
  TITLE: 'Title',
}

export const SORT_OPTIONS = CATALOG_SORTS.map((sort) => ({
  value: sort,
  label: SORT_LABELS[sort],
}))

export function isLevelFilter(value: string): value is CopySourceLevelFilter {
  return LEVEL_OPTIONS.some((option) => option.value === value)
}

export function isSort(value: string): value is LearningCatalogSort {
  return CATALOG_SORTS.some((sort) => sort === value)
}
