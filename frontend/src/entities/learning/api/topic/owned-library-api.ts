import {
  CATALOG_PAGING,
  type LearningOwnedLibraryFilters,
} from '../../model/learning-catalog-filters'
import { learningOwnedTopicLibraryResponseSchema } from '../../model/schemas/topic-owned-library.schema'
import {
  LearningOwnedTopicLibraryDocument,
  executeLearningOperation,
} from '../graphql'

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
