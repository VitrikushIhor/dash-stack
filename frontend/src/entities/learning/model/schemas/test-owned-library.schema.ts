import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from '../learning-english-level'
import { LEARNING_TEST_VISIBILITY } from '../learning-test-visibility'
import { learningCatalogPageSchema } from './learning-catalog.schema'

const learningOwnedTestLibraryPageSchema = learningCatalogPageSchema(
  z.object({
    testId: z.string().min(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    visibility: z.enum(LEARNING_TEST_VISIBILITY).nullable(),
    publishedAt: z.string().datetime().nullable(),
    updatedAt: z.string().datetime(),
    pageOpenCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })
)

export const learningOwnedTestLibraryResponseSchema = z.object({
  learningOwnedTestLibrary: learningOwnedTestLibraryPageSchema,
})
