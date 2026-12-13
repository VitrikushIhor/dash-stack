import { z } from 'zod'
import {
  learningCatalogItemFields,
  learningCatalogPageSchema,
} from './learning-catalog.schema'

const learningTopicCatalogPageSchema = learningCatalogPageSchema(
  z.object({ topicId: z.string().min(1), ...learningCatalogItemFields })
)

export const learningTopicCatalogResponseSchema = z.object({
  learningTopicCatalog: learningTopicCatalogPageSchema,
})

export type LearningTopicCatalogPage = z.infer<
  typeof learningTopicCatalogPageSchema
>
