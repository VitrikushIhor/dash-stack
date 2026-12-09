import { z } from 'zod'

const textNodeSchema = z
  .object({ type: z.literal('text'), text: z.string() })
  .strict()
const paragraphSchema = z
  .object({ type: z.literal('paragraph'), content: z.array(textNodeSchema) })
  .strict()
const documentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(paragraphSchema),
  })
  .strict()

const learningOptionSchema = z
  .object({
    optionId: z.string().min(1),
    label: documentSchema,
  })
  .strict()

export const learningQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('SINGLE_CHOICE'),
    prompt: documentSchema,
    options: z.array(learningOptionSchema).max(10),
    solution: z
      .object({ correctOptionId: z.string().min(1).nullable() })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

export const learningGroupSchema = z
  .object({
    groupId: z.string().min(1),
    title: z.string(),
    instruction: documentSchema,
    material: documentSchema,
    questions: z.array(learningQuestionSchema).max(100),
  })
  .strict()

export const learningDraftSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(learningGroupSchema).max(20),
  })
  .strict()
  .superRefine((draft, context) => {
    const questions = draft.groups.flatMap((group) => group.questions)
    if (
      questions.length > 100 ||
      new Set(draft.groups.map((group) => group.groupId)).size !==
        draft.groups.length ||
      new Set(questions.map((question) => question.questionId)).size !==
        questions.length
    ) {
      context.addIssue({
        code: 'custom',
        message:
          'Groups and questions must have unique IDs and at most 100 questions.',
      })
    }
    for (const question of questions) {
      const optionIds = new Set(
        question.options.map((option) => option.optionId)
      )
      if (
        optionIds.size !== question.options.length ||
        (question.solution.correctOptionId !== null &&
          !optionIds.has(question.solution.correctOptionId))
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Options must have unique IDs and the solution must reference an existing option.',
        })
      }
    }
  })

export type LearningDraft = z.infer<typeof learningDraftSchema>
export type LearningGroup = z.infer<typeof learningGroupSchema>
export type LearningQuestion = z.infer<typeof learningQuestionSchema>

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
                  kind: z.literal('SINGLE_CHOICE'),
                  prompt: documentSchema,
                  options: z.array(learningOptionSchema).min(2).max(10),
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('MULTIPLE_CHOICE'),
                  prompt: documentSchema,
                  options: z.array(learningOptionSchema).min(2).max(10),
                })
                .strict(),
            ])
          ),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((content, context) => {
    const groups = new Set<string>()
    const questions = new Set<string>()

    for (const [groupIndex, group] of content.groups.entries()) {
      if (groups.has(group.groupId)) {
        context.addIssue({
          code: 'custom',
          path: ['groups', groupIndex, 'groupId'],
          message: 'Group IDs must be unique.',
        })
      }
      groups.add(group.groupId)

      for (const [questionIndex, question] of group.questions.entries()) {
        if (questions.has(question.questionId)) {
          context.addIssue({
            code: 'custom',
            path: [
              'groups',
              groupIndex,
              'questions',
              questionIndex,
              'questionId',
            ],
            message: 'Question IDs must be unique.',
          })
        }
        questions.add(question.questionId)

        const optionIds = question.options.map((option) => option.optionId)
        if (new Set(optionIds).size !== optionIds.length) {
          context.addIssue({
            code: 'custom',
            path: ['groups', groupIndex, 'questions', questionIndex, 'options'],
            message: 'Option IDs must be unique within each question.',
          })
        }
      }
    }
  })

export const learningResultSchema = z
  .object({
    attemptId: z.string(),
    resultCapability: z.string().nullable(),
    submittedAt: z
      .string()
      .refine((value) => Number.isFinite(Date.parse(value))),
    expiresAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
    content: playerContentSchema,
    score: z.object({
      earnedPoints: z.number().int().nonnegative(),
      maxPoints: z.number().int().positive(),
      percentage: z.number().int().min(0).max(100),
    }),
    questions: z.array(
      z.discriminatedUnion('kind', [
        z.object({
          questionId: z.string(),
          kind: z.literal('SINGLE_CHOICE'),
          selectedOptionId: z.string().nullable(),
          correctOptionId: z.string(),
          isCorrect: z.boolean(),
          earnedPoints: z.union([z.literal(0), z.literal(1)]),
          maxPoints: z.literal(1),
          explanation: documentSchema.nullable(),
        }),
        z.object({
          questionId: z.string(),
          kind: z.literal('MULTIPLE_CHOICE'),
          selectedOptionIds: z.array(z.string()),
          correctOptionIds: z.array(z.string()).min(1),
          isCorrect: z.boolean(),
          earnedPoints: z.union([z.literal(0), z.literal(1)]),
          maxPoints: z.literal(1),
          explanation: documentSchema.nullable(),
        }),
      ])
    ),
  })
  .strict()
  .superRefine((result, context) => {
    const contentQuestions = result.content.groups.flatMap(
      (group) => group.questions
    )
    const contentById = new Map(
      contentQuestions.map((question) => [question.questionId, question])
    )
    const resultIds = new Set(
      result.questions.map((question) => question.questionId)
    )

    if (
      result.questions.length !== contentQuestions.length ||
      resultIds.size !== result.questions.length ||
      contentQuestions.some((question) => !resultIds.has(question.questionId))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['questions'],
        message:
          'Results must include exactly one result for each content question.',
      })
    }

    for (const [index, questionResult] of result.questions.entries()) {
      const contentQuestion = contentById.get(questionResult.questionId)
      if (!contentQuestion || contentQuestion.kind !== questionResult.kind) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'kind'],
          message: 'The result kind must match its content question.',
        })
        continue
      }

      const optionIds = new Set(
        contentQuestion.options.map((option) => option.optionId)
      )
      const answerIds =
        questionResult.kind === 'MULTIPLE_CHOICE'
          ? [
              ...questionResult.selectedOptionIds,
              ...questionResult.correctOptionIds,
            ]
          : [
              ...(questionResult.selectedOptionId
                ? [questionResult.selectedOptionId]
                : []),
              questionResult.correctOptionId,
            ]

      if (answerIds.some((optionId) => !optionIds.has(optionId))) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message:
            'Result option IDs must belong to the matching content question.',
        })
      }

      if (
        questionResult.kind === 'MULTIPLE_CHOICE' &&
        (new Set(questionResult.selectedOptionIds).size !==
          questionResult.selectedOptionIds.length ||
          new Set(questionResult.correctOptionIds).size !==
            questionResult.correctOptionIds.length)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message: 'Multiple choice result option IDs must be unique.',
        })
      }
    }
  })

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
