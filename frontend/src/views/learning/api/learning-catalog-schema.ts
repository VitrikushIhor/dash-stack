import { z } from 'zod'
import {
  CATALOG_PAGING,
  type LearningCatalogFilters,
} from '../model/learning-catalog-search-params'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'

const safeCount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)

export const learningCatalogItemFields = {
  title: z.string(),
  description: z.string(),
  englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
  publishedAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  pageOpenCount: safeCount,
}

export function learningCatalogPageSchema<Item extends z.ZodTypeAny>(
  item: Item
) {
  return z.object({
    items: z.array(item),
    totalCount: safeCount,
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(CATALOG_PAGING.MAX_PAGE_SIZE),
  })
}

export function learningCatalogVariables(filters: LearningCatalogFilters) {
  return {
    search: filters.search,
    englishLevel: filters.englishLevel,
    sort: filters.sort,
    page: filters.page,
    pageSize: CATALOG_PAGING.PAGE_SIZE,
  }
}
