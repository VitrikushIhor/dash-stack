import { z } from 'zod'
import { CATALOG_PAGING } from '../model/learning-catalog-search-params'
import { LEARNING_ENGLISH_LEVELS } from '../model/learning-english-level'
import type { LearningOwnedLibraryFilters } from '../model/learning-owned-library-search-params'
import { LEARNING_TEST_VISIBILITY } from '../model/learning-test-visibility'
import { LearningOwnedTopicLibraryDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'
import { learningCatalogPageSchema } from './learning-catalog-schema'

const learningOwnedTopicLibraryPageSchema = learningCatalogPageSchema(
  z.object({
    topicId: z.string().min(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    visibility: z.enum(LEARNING_TEST_VISIBILITY),
    publishedAt: z.string().datetime().nullable(),
    updatedAt: z.string().datetime(),
    pageOpenCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })
)

const learningOwnedTopicLibraryResponseSchema = z.object({
  learningOwnedTopicLibrary: learningOwnedTopicLibraryPageSchema,
})

export const learningOwnedTopicLibraryApi = {
  search: async (filters: LearningOwnedLibraryFilters) => {
    const result = await executeLearningOperation(
      LearningOwnedTopicLibraryDocument,
      { page: filters.page, pageSize: CATALOG_PAGING.PAGE_SIZE },
      learningOwnedTopicLibraryResponseSchema
    )
    return result.learningOwnedTopicLibrary
  },
}
