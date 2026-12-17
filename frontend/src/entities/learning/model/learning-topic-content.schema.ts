import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from './learning-english-level'
import { createLearningMaterialBlockSchema } from './learning-material-block.schema'
import { LEARNING_TEST_VISIBILITY } from './learning-test-visibility'
import { TOPIC_EXERCISE_STATUSES } from './learning-topic-exercise'

export const MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS = 50

const materialBlockSchema = createLearningMaterialBlockSchema(
  z.string().refine((text) => !/[\r\n\u0085\u2028\u2029]/u.test(text))
)

export const learningMaterialDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(materialBlockSchema),
  })
  .strict()
  .superRefine((document, context) => {
    const imageCount = document.content.filter(
      (block) => block.type === 'figure'
    ).length
    if (imageCount > MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS) {
      context.addIssue({
        code: 'custom',
        message: 'Learning topic materials exceed the image insertion limit',
        path: ['content'],
      })
    }
  })

export const learningTopicDraftContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    materials: learningMaterialDocumentSchema,
  })
  .strict()

export const learningTopicDraftSchema = z
  .object({
    topicId: z.string().min(1),
    revision: z.number().int().nonnegative(),
    accessRevision: z.number().int().nonnegative(),
    visibility: z.enum(LEARNING_TEST_VISIBILITY),
    content: learningTopicDraftContentSchema,
    exercises: z.array(
      z
        .object({
          testId: z.string().min(1),
          title: z.string().nullable(),
          draftPosition: z.number().int().nonnegative().nullable(),
          publishedPosition: z.number().int().nonnegative().nullable(),
          status: z.enum(TOPIC_EXERCISE_STATUSES),
        })
        .strict()
    ),
  })
  .strict()

export type LearningTopicDraftContent = z.infer<
  typeof learningTopicDraftContentSchema
>
export type LearningTopicDraft = z.infer<typeof learningTopicDraftSchema>
export type LearningMaterialDocument = z.infer<
  typeof learningMaterialDocumentSchema
>
export type {
  LearningMaterialBlock,
  LearningMaterialInlineNode,
} from './learning-material-block.schema'
