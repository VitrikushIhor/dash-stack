import { z } from 'zod'
import {
  type LearningTestCatalogFilters,
  learningEnglishLevels,
} from '../model/learning-test-catalog-search-params'
import { LearningTestCatalogDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const learningTestCatalogPageSchema = z.object({
  items: z.array(
    z.object({
      testId: z.string().min(1),
      title: z.string(),
      description: z.string(),
      englishLevel: z.enum([...learningEnglishLevels]).nullable(),
      publishedAt: z
        .string()
        .refine((value) => Number.isFinite(Date.parse(value))),
      pageOpenCount: z
        .number()
        .int()
        .nonnegative()
        .max(Number.MAX_SAFE_INTEGER),
    })
  ),
  totalCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive().max(50),
})

const learningTestCatalogResponseSchema = z.object({
  learningTestCatalog: learningTestCatalogPageSchema,
})

export const learningTestCatalogApi = {
  search: async (filters: LearningTestCatalogFilters) => {
    const result = await executeLearningOperation(
      LearningTestCatalogDocument,
      {
        search: filters.search,
        englishLevel: filters.englishLevel,
        sort: filters.sort,
        page: filters.page,
        pageSize: 20,
      },
      learningTestCatalogResponseSchema
    )
    return result.learningTestCatalog
  },
}
