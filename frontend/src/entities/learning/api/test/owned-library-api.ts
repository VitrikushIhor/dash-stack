import {
  CATALOG_PAGING,
  type LearningOwnedLibraryFilters,
} from '../../model/learning-catalog-filters'
import { learningOwnedTestLibraryResponseSchema } from '../../model/schemas/test-owned-library.schema'
import {
  LearningOwnedTestLibraryDocument,
  executeLearningOperation,
} from '../graphql'

export const learningOwnedTestLibraryApi = {
  search: async (filters: LearningOwnedLibraryFilters) => {
    const result = await executeLearningOperation(
      LearningOwnedTestLibraryDocument,
      { page: filters.page, pageSize: CATALOG_PAGING.PAGE_SIZE },
      learningOwnedTestLibraryResponseSchema
    )
    return result.learningOwnedTestLibrary
  },
}
