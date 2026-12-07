import { z } from 'zod'
import {
  type LearningTopicCatalogFilters,
  learningEnglishLevels,
} from '../model/learning-topic-catalog-search-params'
import { LearningTopicCatalogDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const learningTopicCatalogPageSchema = z.object({
  items: z.array(
    z.object({
      topicId: z.string().min(1),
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

const learningTopicCatalogResponseSchema = z.object({
  learningTopicCatalog: learningTopicCatalogPageSchema,
})

export type LearningTopicCatalogPage = z.infer<
  typeof learningTopicCatalogPageSchema
>

export const learningTopicCatalogApi = {
  search: async (filters: LearningTopicCatalogFilters) => {
    const result = await executeLearningOperation(
      LearningTopicCatalogDocument,
      {
        search: filters.search,
        englishLevel: filters.englishLevel,
        sort: filters.sort,
        page: filters.page,
        pageSize: 20,
      },
      learningTopicCatalogResponseSchema
    )
    return result.learningTopicCatalog
  },
}
