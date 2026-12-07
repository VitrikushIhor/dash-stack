import { z } from 'zod'
import { learningEnglishLevels } from '../model/learning-test-catalog-search-params'
import type { LearningTestCopySourceFilters } from '../model/learning-test-copy-source-search-params'
import { LearningTestCopySourcesDocument } from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const learningTestCopySourcesPageSchema = z.object({
  items: z.array(
    z.object({
      testId: z.string().min(1),
      snapshot: z.enum(['DRAFT', 'PUBLISHED']),
      revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      title: z.string(),
      description: z.string(),
      englishLevel: z.enum([...learningEnglishLevels]).nullable(),
      isOwnedByActor: z.boolean(),
    })
  ),
  totalCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive().max(50),
})

const learningTestCopySourcesResponseSchema = z.object({
  learningTestCopySources: learningTestCopySourcesPageSchema,
})

export const learningTestCopySourceApi = {
  search: async (filters: LearningTestCopySourceFilters) => {
    const result = await executeLearningOperation(
      LearningTestCopySourcesDocument,
      {
        search: filters.search,
        englishLevel: filters.englishLevel,
        sort: filters.sort,
        page: filters.page,
        pageSize: 20,
      },
      learningTestCopySourcesResponseSchema
    )
    return result.learningTestCopySources
  },
}
