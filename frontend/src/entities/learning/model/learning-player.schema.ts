import { z } from 'zod'
import { documentSchema } from './learning-document.schema'
import { QUESTION_KIND } from './learning-question-constants'
import {
  gapsPlayerQuestionSchema,
  learningOptionsSchema,
  matchingPlayerQuestionSchema,
  multipleChoicePlayerOptionsSchema,
} from './learning-question.schema'

export const playerContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(
      z
        .object({
          groupId: z.string(),
          title: z.string(),
          instruction: documentSchema,
          material: documentSchema,
          questions: z.array(
            z.discriminatedUnion('kind', [
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
                  prompt: documentSchema,
                  options: learningOptionsSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal(QUESTION_KIND.TEXT),
                  prompt: documentSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
                  prompt: documentSchema,
                  options: multipleChoicePlayerOptionsSchema,
                })
                .strict(),
              gapsPlayerQuestionSchema,
              matchingPlayerQuestionSchema,
            ])
          ),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((content, context) => {
    const questionIds = content.groups.flatMap((group) =>
      group.questions.map((question) => question.questionId)
    )
    if (new Set(questionIds).size !== questionIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['groups'],
        message: 'Player question IDs must be unique.',
      })
    }
  })
