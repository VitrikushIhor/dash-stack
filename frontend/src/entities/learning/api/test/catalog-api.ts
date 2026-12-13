import { type LearningCatalogFilters } from '../../model/learning-catalog-filters'
import { learningCatalogVariables } from '../../model/schemas/learning-catalog.schema'
import { learningTestCatalogResponseSchema } from '../../model/schemas/test-catalog.schema'
import {
  LearningTestCatalogDocument,
  executeLearningOperation,
} from '../graphql'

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
