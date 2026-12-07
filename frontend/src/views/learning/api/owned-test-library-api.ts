import { z } from 'zod'
import type { LearningOwnedTestLibraryFilters } from '../model/learning-owned-test-library-search-params'
import { learningEnglishLevels } from '../model/learning-test-catalog-search-params'
import { LearningOwnedTestLibraryDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const learningOwnedTestLibraryPageSchema = z.object({
  items: z.array(
    z.object({
      testId: z.string().min(1),
      title: z.string(),
      description: z.string(),
      englishLevel: z.enum([...learningEnglishLevels]).nullable(),
      visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']).nullable(),
      publishedAt: z.string().datetime().nullable(),
      updatedAt: z.string().datetime(),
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

const learningOwnedTestLibraryResponseSchema = z.object({
  learningOwnedTestLibrary: learningOwnedTestLibraryPageSchema,
})

export const learningOwnedTestLibraryApi = {
  search: async (filters: LearningOwnedTestLibraryFilters) => {
    const result = await executeLearningOperation(
      LearningOwnedTestLibraryDocument,
      { page: filters.page, pageSize: 20 },
      learningOwnedTestLibraryResponseSchema
    )
    return result.learningOwnedTestLibrary
  },
}
