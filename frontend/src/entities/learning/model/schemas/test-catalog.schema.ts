import { z } from 'zod'
import {
  learningCatalogItemFields,
  learningCatalogPageSchema,
} from './learning-catalog.schema'

const learningTestCatalogPageSchema = learningCatalogPageSchema(
  z.object({ testId: z.string().min(1), ...learningCatalogItemFields })
)

export const learningTestCatalogResponseSchema = z.object({
  learningTestCatalog: learningTestCatalogPageSchema,
})

export type LearningTestCatalogPage = z.infer<
  typeof learningTestCatalogPageSchema
>
