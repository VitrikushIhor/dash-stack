import { z } from 'zod'
import {
  LearningTestCatalogDocument,
  executeLearningOperation,
} from '@/shared/api/learning-graphql'
import type { LearningCatalogFilters } from '../model/learning-catalog-search-params'
import {
  learningCatalogItemFields,
  learningCatalogPageSchema,
  learningCatalogVariables,
} from './learning-catalog-schema'

const learningTestCatalogPageSchema = learningCatalogPageSchema(
  z.object({ testId: z.string().min(1), ...learningCatalogItemFields })
)

const learningTestCatalogResponseSchema = z.object({
  learningTestCatalog: learningTestCatalogPageSchema,
})

export type LearningTestCatalogPage = z.infer<
  typeof learningTestCatalogPageSchema
>

export const learningTestCatalogApi = {
  search: async (filters: LearningCatalogFilters) => {
    const result = await executeLearningOperation(
      LearningTestCatalogDocument,
      learningCatalogVariables(filters),
      learningTestCatalogResponseSchema
    )
    return result.learningTestCatalog
  },
}
