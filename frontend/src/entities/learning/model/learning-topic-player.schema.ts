import { z } from 'zod'
import { LEARNING_ENGLISH_LEVELS } from './learning-english-level'
import { createLearningMaterialBlockSchema } from './learning-material-block.schema'

const materialBlockSchema = createLearningMaterialBlockSchema(z.string())

const learningMaterialDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(materialBlockSchema),
  })
  .strict()

export const TOPIC_PLAYER_EXERCISE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESTRICTED: 'RESTRICTED',
} as const

const TOPIC_PLAYER_EXERCISE_STATUSES = Object.values(
  TOPIC_PLAYER_EXERCISE_STATUS
)

function exposesExerciseMetadata(exercise: {
  readonly title: string | null
  readonly description: string | null
  readonly englishLevel: string | null
  readonly versionNumber: number | null
}): boolean {
  const metadata = [
    exercise.title,
    exercise.description,
    exercise.englishLevel,
    exercise.versionNumber,
  ]
  return metadata.some((value) => value !== null)
}

export const learningTopicPlayerContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
    materials: learningMaterialDocumentSchema,
    exercises: z.array(
      z
        .object({
          testId: z.string().min(1),
          position: z.number().int().nonnegative(),
          title: z.string().nullable(),
          description: z.string().nullable(),
          englishLevel: z.enum(LEARNING_ENGLISH_LEVELS).nullable(),
          versionNumber: z.number().int().positive().nullable(),
          status: z.enum(TOPIC_PLAYER_EXERCISE_STATUSES),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((content, context) => {
    content.exercises.forEach((exercise, index) => {
      if (
        exercise.status === TOPIC_PLAYER_EXERCISE_STATUS.RESTRICTED &&
        exposesExerciseMetadata(exercise)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['exercises', index],
          message: 'Restricted exercises must not expose content metadata.',
        })
      }
    })
  })

export type LearningTopicPlayerContent = z.infer<
  typeof learningTopicPlayerContentSchema
>
export type LearningTopicPlayerExercise =
  LearningTopicPlayerContent['exercises'][number]
