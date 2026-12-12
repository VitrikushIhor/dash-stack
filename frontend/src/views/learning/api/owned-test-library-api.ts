import { z } from 'zod'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'
import type { LearningOwnedTestLibraryFilters } from '../model/learning-owned-test-library-search-params'
import { LEARNING_TEST_VISIBILITY } from '../model/learning-test-visibility'
import { LearningOwnedTestLibraryDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'
import { learningCatalogPageSchema } from './learning-catalog-schema'

const learningOwnedTestLibraryPageSchema = learningCatalogPageSchema(
  z.object({
    testId: z.string().min(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    visibility: z.enum(LEARNING_TEST_VISIBILITY).nullable(),
    publishedAt: z.string().datetime().nullable(),
    updatedAt: z.string().datetime(),
    pageOpenCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })
)

const learningOwnedTestLibraryResponseSchema = z.object({
  learningOwnedTestLibrary: learningOwnedTestLibraryPageSchema,
})

export type LearningOwnedTestLibraryPage = z.infer<
  typeof learningOwnedTestLibraryPageSchema
>

export const learningOwnedTestLibraryApi = {
  search: async (filters: LearningOwnedTestLibraryFilters) => {
    const result = await executeLearningOperation(
      LearningOwnedTestLibraryDocument,
      { page: filters.page, pageSize: CATALOG_PAGING.PAGE_SIZE },
      learningOwnedTestLibraryResponseSchema
    )
    return result.learningOwnedTestLibrary
  },
}
