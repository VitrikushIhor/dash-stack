import { type LearningCatalogFilters } from '../../model/learning-catalog-filters'
import { learningCatalogVariables } from '../../model/schemas/learning-catalog.schema'
import { learningTopicCatalogResponseSchema } from '../../model/schemas/topic-catalog.schema'
import {
  LearningTopicCatalogDocument,
  executeLearningOperation,
} from '../graphql'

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
