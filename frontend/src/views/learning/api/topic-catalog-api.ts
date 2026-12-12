import { z } from 'zod'
import type { LearningCatalogFilters } from '../model/learning-catalog-search-params'
import { LearningTopicCatalogDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'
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
