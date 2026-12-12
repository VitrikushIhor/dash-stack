import { z } from 'zod'
import {
  LearningTopicCatalogDocument,
  executeLearningOperation,
} from '@/shared/api/learning-graphql'
import type { LearningCatalogFilters } from '../model/learning-catalog-search-params'
import {
  learningCatalogItemFields,
  learningCatalogPageSchema,
  learningCatalogVariables,
} from './learning-catalog-schema'

const learningTopicCatalogPageSchema = learningCatalogPageSchema(
  z.object({ topicId: z.string().min(1), ...learningCatalogItemFields })
)

const learningTopicCatalogResponseSchema = z.object({
  learningTopicCatalog: learningTopicCatalogPageSchema,
})

export type LearningTopicCatalogPage = z.infer<
  typeof learningTopicCatalogPageSchema
>

export const learningTopicCatalogApi = {
  search: async (filters: LearningCatalogFilters) => {
    const result = await executeLearningOperation(
      LearningTopicCatalogDocument,
      learningCatalogVariables(filters),
      learningTopicCatalogResponseSchema
    )
    return result.learningTopicCatalog
  },
}
