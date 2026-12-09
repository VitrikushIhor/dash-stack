import { z } from 'zod'
import type { LearningOwnedTopicLibraryFilters } from '../model/learning-owned-topic-library-search-params'
import { LearningOwnedTopicsDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const pageSchema = z.object({
  items: z.array(
    z.object({
      topicId: z.string().min(1),
      title: z.string(),
      description: z.string(),
      englishLevel: z.string().nullable(),
      visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']),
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

const responseSchema = z.object({ learningOwnedTopics: pageSchema })

export const learningOwnedTopicLibraryApi = {
  search: async (filters: LearningOwnedTopicLibraryFilters) => {
    const result = await executeLearningOperation(
      LearningOwnedTopicsDocument,
      { page: filters.page, pageSize: 20 },
      responseSchema
    )
    return result.learningOwnedTopics
  },
}
