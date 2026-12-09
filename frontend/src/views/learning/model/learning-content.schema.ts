import { z } from 'zod'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'

export const LEARNING_DOCUMENT_LIMITS = {
  MAX_SERIALIZED_SIZE_BYTES: 1_048_576,
  MAX_NODES: 10_000,
} as const

function learningDocumentLimitMessages(
  document: unknown,
  nodeCount: number
): string[] {
  if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) {
    return [
      `Learning documents may contain at most ${LEARNING_DOCUMENT_LIMITS.MAX_NODES} nodes.`,
    ]
  }
  const serializedByteLength = new TextEncoder().encode(
    JSON.stringify(document)
  ).byteLength
  if (
    serializedByteLength > LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES
  ) {
    return [
      `Learning documents may not exceed ${LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES} serialized bytes.`,
    ]
  }
  return []
}

function addLearningDocumentLimitIssues(
  document: unknown,
  nodeCount: number,
  context: z.RefinementCtx
): void {
  for (const message of learningDocumentLimitMessages(document, nodeCount)) {
    context.addIssue({ code: 'custom', message })
  }
}

function countParagraphDocumentNodes(
  paragraphs: readonly { content: readonly unknown[] }[]
): number {
  let nodeCount = 1
  for (const paragraph of paragraphs) {
    nodeCount += 1 + paragraph.content.length
    if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) return nodeCount
  }
  return nodeCount
}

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
  .superRefine((document, context) => {
    addLearningDocumentLimitIssues(
      document,
      countParagraphDocumentNodes(document.content),
      context
    )
  })

const learningLabelMarkSchema = z
  .object({
    type: z.enum(['bold', 'italic', 'underline']),
  })
  .strict()
const learningLabelTextNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z.array(learningLabelMarkSchema).max(3).optional(),
  })
  .strict()
  .superRefine((node, context) => {
    const marks = node.marks?.map(({ type }) => type) ?? []
    if (new Set(marks).size !== marks.length) {
      context.addIssue({
        code: 'custom',
        path: ['marks'],
        message: 'Learning label marks must be unique.',
      })
    }
  })
const learningLabelDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(
      z
        .object({
          type: z.literal('paragraph'),
          content: z.array(learningLabelTextNodeSchema),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((document, context) => {
    addLearningDocumentLimitIssues(
      document,
      countParagraphDocumentNodes(document.content),
      context
    )
  })

const gapNodeSchema = z
  .object({ type: z.literal('gap'), gapId: z.string().min(1) })
  .strict()
const gapPromptInlineNodeSchema = z.discriminatedUnion('type', [
  textNodeSchema,
  gapNodeSchema,
])
const gapPromptParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(gapPromptInlineNodeSchema),
  })
  .strict()
const gapPromptListItemSchema = z
  .object({
    type: z.literal('listItem'),
    content: z.array(gapPromptParagraphSchema).min(1),
  })
  .strict()
const gapPromptListSchema = z
  .object({
    type: z.enum(['bulletList', 'orderedList']),
    content: z.array(gapPromptListItemSchema).min(1),
  })
  .strict()
const gapPromptBlockSchema = z.discriminatedUnion('type', [
  gapPromptParagraphSchema,
  gapPromptListSchema,
])
const gapPromptSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(gapPromptBlockSchema),
  })
  .strict()
  .superRefine((prompt, context) => {
    let nodeCount = 1
    countBlocks: for (const block of prompt.content) {
      if (block.type === 'paragraph') {
        nodeCount += 1 + block.content.length
        if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) break
        continue
      }
      nodeCount += 1
      if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) break
      for (const item of block.content) {
        nodeCount += 1
        if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) break countBlocks
        for (const paragraph of item.content) {
          nodeCount += 1 + paragraph.content.length
          if (nodeCount > LEARNING_DOCUMENT_LIMITS.MAX_NODES) break countBlocks
        }
      }
    }
    addLearningDocumentLimitIssues(prompt, nodeCount, context)
  })

function gapPromptParagraphs(
  prompt: z.infer<typeof gapPromptSchema>
): z.infer<typeof gapPromptParagraphSchema>[] {
  return prompt.content.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.content.flatMap((item) => item.content)
  )
}

const learningOptionSchema = z
  .object({
    optionId: z.string().min(1),
    label: learningLabelDocumentSchema,
  })
  .strict()

const learningOptionsSchema = z
  .array(learningOptionSchema)
  .max(10)
  .superRefine((options, context) => {
    if (
      new Set(options.map((option) => option.optionId)).size !== options.length
    )
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const multipleChoicePlayerOptionsSchema = learningOptionsSchema.min(2)

const optionIdsSchema = z
  .array(z.string().min(1))
  .max(10)
  .superRefine((optionIds, context) => {
    if (new Set(optionIds).size !== optionIds.length)
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const textAlternativeSchema = z.string().superRefine((answer, context) => {
  if (!isPersistableTextAnswer(answer)) {
    context.addIssue({
      code: 'custom',
      message: 'Text answers contain unsupported Unicode characters.',
    })
  }
  if (countTextAnswerGraphemes(answer) > MAX_TEXT_ANSWER_GRAPHEMES) {
    context.addIssue({
      code: 'custom',
      message: `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} graphemes or fewer.`,
    })
  }
})

const singleChoiceQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('SINGLE_CHOICE'),
    prompt: documentSchema,
    options: learningOptionsSchema,
    solution: z
      .object({ correctOptionId: z.string().min(1).nullable() })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const textQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('TEXT'),
    prompt: documentSchema,
    configuration: z.object({}).strict(),
    solution: z
      .object({
        acceptedAnswers: z
          .array(textAlternativeSchema)
          .max(MAX_TEXT_ANSWER_ALTERNATIVES),
      })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const multipleChoiceQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('MULTIPLE_CHOICE'),
    prompt: documentSchema,
    configuration: z.object({ options: learningOptionsSchema }).strict(),
    solution: z
      .object({ correctOptionIds: z.array(z.string().min(1)) })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const textGapDefinitionSchema = z
  .object({ gapId: z.string().min(1), mode: z.literal('TEXT') })
  .strict()
const selectGapDefinitionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal('SELECT'),
    options: learningOptionsSchema,
  })
  .strict()
const gapDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  selectGapDefinitionSchema,
])
const textGapSolutionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal('TEXT'),
    acceptedAnswers: z
      .array(textAlternativeSchema)
      .max(MAX_TEXT_ANSWER_ALTERNATIVES),
  })
  .strict()
const selectGapSolutionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal('SELECT'),
    correctOptionId: z.string().min(1).nullable(),
  })
  .strict()
const gapSolutionSchema = z.discriminatedUnion('mode', [
  textGapSolutionSchema,
  selectGapSolutionSchema,
])
const gapsQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('GAPS'),
    prompt: gapPromptSchema,
    configuration: z
      .object({ gaps: z.array(gapDefinitionSchema).max(20) })
      .strict(),
    solution: z.object({ gaps: z.array(gapSolutionSchema).max(20) }).strict(),
    explanation: documentSchema,
  })
  .strict()

const matchingElementSchema = z
  .object({ elementId: z.string().min(1), label: learningLabelDocumentSchema })
  .strict()
const matchingElementsSchema = z.array(matchingElementSchema).max(20)
const matchingPairSchema = z
  .object({ leftId: z.string().min(1), rightId: z.string().min(1) })
  .strict()
const matchingQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('MATCHING'),
    prompt: documentSchema,
    configuration: z
      .object({ left: matchingElementsSchema, right: matchingElementsSchema })
      .strict(),
    solution: z.object({ pairs: z.array(matchingPairSchema).max(20) }).strict(),
    explanation: documentSchema,
  })
  .strict()
  .superRefine((question, context) => {
    const leftElementIds = question.configuration.left.map(
      ({ elementId }) => elementId
    )
    const rightElementIds = question.configuration.right.map(
      ({ elementId }) => elementId
    )
    const leftIds = new Set(leftElementIds)
    const rightIds = new Set(rightElementIds)
    if (
      leftIds.size !== leftElementIds.length ||
      rightIds.size !== rightElementIds.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['configuration'],
        message: 'Matching element IDs must be unique within each side.',
      })
    }
    if (leftElementIds.some((elementId) => rightIds.has(elementId))) {
      context.addIssue({
        code: 'custom',
        path: ['configuration'],
        message: 'Matching element IDs must be unique across both sides.',
      })
    }
    const assignedLeftIds = new Set<string>()
    const assignedRightIds = new Set<string>()
    question.solution.pairs.forEach((pair, index) => {
      if (
        !leftIds.has(pair.leftId) ||
        !rightIds.has(pair.rightId) ||
        assignedLeftIds.has(pair.leftId) ||
        assignedRightIds.has(pair.rightId)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['solution', 'pairs', index],
          message:
            'Matching assignments must reference existing, unassigned elements.',
        })
      }
      assignedLeftIds.add(pair.leftId)
      assignedRightIds.add(pair.rightId)
    })
  })

const gapsPlayerDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  z
    .object({
      gapId: z.string().min(1),
      mode: z.literal('SELECT'),
      options: multipleChoicePlayerOptionsSchema,
    })
    .strict(),
])
const gapsPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal('GAPS'),
    prompt: gapPromptSchema,
    configuration: z
      .object({ gaps: z.array(gapsPlayerDefinitionSchema).min(1).max(20) })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    const gapIds = question.configuration.gaps.map(({ gapId }) => gapId)
    const promptGapIds = gapPromptParagraphs(question.prompt).flatMap(
      (paragraph) =>
        paragraph.content.flatMap((node) =>
          node.type === 'gap' ? [node.gapId] : []
        )
    )
    if (
      new Set(gapIds).size !== gapIds.length ||
      new Set(promptGapIds).size !== promptGapIds.length ||
      gapIds.length !== promptGapIds.length ||
      gapIds.some((gapId) => !promptGapIds.includes(gapId))
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Player prompt nodes must match the gap configuration.',
      })
    }
  })

const matchingPlayerElementsSchema = z
  .array(matchingElementSchema)
  .min(2)
  .max(20)
  .superRefine((elements, context) => {
    if (
      new Set(elements.map(({ elementId }) => elementId)).size !==
      elements.length
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Element IDs must be unique.',
      })
    }
  })
const matchingPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal('MATCHING'),
    prompt: documentSchema,
    configuration: z
      .object({
        left: matchingPlayerElementsSchema,
        right: matchingPlayerElementsSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    const leftIds = new Set(
      question.configuration.left.map(({ elementId }) => elementId)
    )
    if (
      question.configuration.right.some(({ elementId }) =>
        leftIds.has(elementId)
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['configuration'],
        message: 'Matching element IDs must be unique across both sides.',
      })
    }
    if (
      question.configuration.left.length !== question.configuration.right.length
    )
      context.addIssue({
        code: 'custom',
        path: ['configuration', 'right'],
        message: 'Matching sides must contain the same number of elements.',
      })
  })
export const learningQuestionSchema = z.discriminatedUnion('kind', [
  singleChoiceQuestionSchema,
  multipleChoiceQuestionSchema,
  textQuestionSchema,
  gapsQuestionSchema,
  matchingQuestionSchema,
])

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
      if (question.kind === 'TEXT') continue
      if (question.kind === 'GAPS') {
        const definitionIds = question.configuration.gaps.map(
          ({ gapId }) => gapId
        )
        const promptGapIds = gapPromptParagraphs(question.prompt).flatMap(
          (paragraph) =>
            paragraph.content.flatMap((node) =>
              node.type === 'gap' ? [node.gapId] : []
            )
        )
        const solutionsById = new Map(
          question.solution.gaps.map(
            (solution) => [solution.gapId, solution] as const
          )
        )
        if (
          new Set(definitionIds).size !== definitionIds.length ||
          new Set(promptGapIds).size !== promptGapIds.length ||
          promptGapIds.length !== definitionIds.length ||
          promptGapIds.some((gapId) => !definitionIds.includes(gapId)) ||
          question.solution.gaps.length !== definitionIds.length ||
          solutionsById.size !== definitionIds.length
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Each gap needs one unique prompt node, definition and solution.',
          })
        }
        for (const definition of question.configuration.gaps) {
          const solution = solutionsById.get(definition.gapId)
          if (!solution || solution.mode !== definition.mode) {
            context.addIssue({
              code: 'custom',
              message:
                'Gap definitions and solutions must use the same IDs and modes.',
            })
            continue
          }
          if (definition.mode === 'SELECT') {
            const optionIds = new Set(
              definition.options.map(({ optionId }) => optionId)
            )
            if (
              optionIds.size !== definition.options.length ||
              (solution.mode === 'SELECT' &&
                solution.correctOptionId !== null &&
                !optionIds.has(solution.correctOptionId))
            ) {
              context.addIssue({
                code: 'custom',
                message:
                  'Selectable gaps need unique options and a valid correct option.',
              })
            }
          }
        }
        continue
      }
      if (question.kind === 'MATCHING') continue
      if (question.kind === 'MULTIPLE_CHOICE') {
        const options = question.configuration.options
        const optionIds = new Set(options.map((option) => option.optionId))
        if (
          optionIds.size !== options.length ||
          new Set(question.solution.correctOptionIds).size !==
            question.solution.correctOptionIds.length ||
          question.solution.correctOptionIds.some((id) => !optionIds.has(id))
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Options and correct option IDs must be unique and solutions must reference existing options.',
          })
        }
        continue
      }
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
                  options: learningOptionsSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('TEXT'),
                  prompt: documentSchema,
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('MULTIPLE_CHOICE'),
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
        z
          .object({
            questionId: z.string(),
            kind: z.literal('SINGLE_CHOICE'),
            selectedOptionId: z.string().nullable(),
            correctOptionId: z.string(),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        z
          .object({
            questionId: z.string(),
            kind: z.literal('TEXT'),
            text: z.string().nullable(),
            acceptedAnswers: z
              .array(textAlternativeSchema)
              .min(1)
              .max(MAX_TEXT_ANSWER_ALTERNATIVES),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        z
          .object({
            questionId: z.string(),
            kind: z.literal('MULTIPLE_CHOICE'),
            selectedOptionIds: optionIdsSchema,
            correctOptionIds: optionIdsSchema.min(1),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        z
          .object({
            questionId: z.string(),
            kind: z.literal('GAPS'),
            gaps: z.array(
              z.discriminatedUnion('mode', [
                z
                  .object({
                    gapId: z.string(),
                    mode: z.literal('TEXT'),
                    text: z.string().nullable(),
                    acceptedAnswers: z
                      .array(textAlternativeSchema)
                      .min(1)
                      .max(MAX_TEXT_ANSWER_ALTERNATIVES),
                    isCorrect: z.boolean(),
                    earnedPoints: z.union([z.literal(0), z.literal(1)]),
                    maxPoints: z.literal(1),
                  })
                  .strict(),
                z
                  .object({
                    gapId: z.string(),
                    mode: z.literal('SELECT'),
                    selectedOptionId: z.string().nullable(),
                    correctOptionId: z.string(),
                    isCorrect: z.boolean(),
                    earnedPoints: z.union([z.literal(0), z.literal(1)]),
                    maxPoints: z.literal(1),
                  })
                  .strict(),
              ])
            ),
            earnedPoints: z.number().int().nonnegative(),
            maxPoints: z.number().int().positive(),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        z
          .object({
            questionId: z.string(),
            kind: z.literal('MATCHING'),
            pairs: z.array(
              z
                .object({
                  leftId: z.string(),
                  selectedRightId: z.string().nullable(),
                  correctRightId: z.string(),
                  isCorrect: z.boolean(),
                  earnedPoints: z.union([z.literal(0), z.literal(1)]),
                  maxPoints: z.literal(1),
                })
                .strict()
            ),
            earnedPoints: z.number().int().nonnegative(),
            maxPoints: z.number().int().positive(),
            explanation: documentSchema.nullable(),
          })
          .strict(),
      ])
    ),
  })
  .strict()
  .superRefine((result, context) => {
    const questionsById = new Map(
      result.content.groups
        .flatMap((group) => group.questions)
        .map((question) => [question.questionId, question] as const)
    )
    const resultsByQuestionId = new Map<
      string,
      (typeof result.questions)[number]
    >()

    result.questions.forEach((answer, index) => {
      const question = questionsById.get(answer.questionId)
      if (!question || question.kind !== answer.kind) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Result must match a player question of the same kind.',
        })
      }

      if (resultsByQuestionId.has(answer.questionId)) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Each player question must have exactly one result.',
        })
      }
      resultsByQuestionId.set(answer.questionId, answer)

      if (answer.kind === 'GAPS' && question?.kind === 'GAPS') {
        const definitions = new Map(
          question.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
        )
        if (
          answer.gaps.length !== definitions.size ||
          new Set(answer.gaps.map(({ gapId }) => gapId)).size !==
            answer.gaps.length ||
          answer.earnedPoints !==
            answer.gaps.reduce((total, gap) => total + gap.earnedPoints, 0) ||
          answer.maxPoints !== answer.gaps.length ||
          answer.gaps.some((gap) => {
            const definition = definitions.get(gap.gapId)
            return (
              !definition ||
              definition.mode !== gap.mode ||
              gap.isCorrect !== (gap.earnedPoints === 1) ||
              (gap.mode === 'SELECT' &&
                definition.mode === 'SELECT' &&
                (!definition.options.some(
                  (option) => option.optionId === gap.correctOptionId
                ) ||
                  (gap.selectedOptionId !== null &&
                    !definition.options.some(
                      (option) => option.optionId === gap.selectedOptionId
                    ))))
            )
          })
        ) {
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'gaps'],
            message:
              'Gaps result IDs and modes must match the player question.',
          })
        }
        return
      }
      if (answer.kind === 'MATCHING' && question?.kind === 'MATCHING') {
        const leftIds = new Set(
          question.configuration.left.map(({ elementId }) => elementId)
        )
        const rightIds = new Set(
          question.configuration.right.map(({ elementId }) => elementId)
        )
        const correctRightIds = new Set<string>()
        const selectedRightIds = new Set<string>()
        const matchesInvalidContract =
          answer.pairs.length !== leftIds.size ||
          new Set(answer.pairs.map(({ leftId }) => leftId)).size !==
            answer.pairs.length ||
          answer.earnedPoints !==
            answer.pairs.reduce(
              (total, pair) => total + pair.earnedPoints,
              0
            ) ||
          answer.maxPoints !== answer.pairs.length ||
          answer.pairs.some((pair) => {
            const invalid =
              !leftIds.has(pair.leftId) ||
              !rightIds.has(pair.correctRightId) ||
              (pair.selectedRightId !== null &&
                !rightIds.has(pair.selectedRightId)) ||
              (pair.selectedRightId !== null &&
                selectedRightIds.has(pair.selectedRightId)) ||
              correctRightIds.has(pair.correctRightId) ||
              pair.isCorrect !==
                (pair.selectedRightId !== null &&
                  pair.selectedRightId === pair.correctRightId) ||
              pair.isCorrect !== (pair.earnedPoints === 1)
            correctRightIds.add(pair.correctRightId)
            if (pair.selectedRightId !== null)
              selectedRightIds.add(pair.selectedRightId)
            return invalid
          })
        if (matchesInvalidContract) {
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'pairs'],
            message:
              'Matching result IDs, assignments and points must match the player question.',
          })
        }
        return
      }
      if (
        answer.kind !== 'MULTIPLE_CHOICE' ||
        question?.kind !== 'MULTIPLE_CHOICE'
      ) {
        return
      }

      const optionIds = new Set(
        question.options.map((option) => option.optionId)
      )
      if (
        [...answer.selectedOptionIds, ...answer.correctOptionIds].some(
          (optionId) => !optionIds.has(optionId)
        )
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message: 'Multiple-choice result IDs must match player options.',
        })
      }
    })

    for (const question of questionsById.values()) {
      const answer = resultsByQuestionId.get(question.questionId)
      if (!answer || answer.kind !== question.kind) {
        context.addIssue({
          code: 'custom',
          path: ['questions'],
          message:
            'Every player question must have exactly one matching result of the same kind.',
        })
        continue
      }

      if (question.kind === 'MATCHING' && answer.kind === 'MATCHING') {
        const correctRightIds = answer.pairs.map(
          ({ correctRightId }) => correctRightId
        )
        const configuredRightIds = question.configuration.right.map(
          ({ elementId }) => elementId
        )
        if (
          new Set(correctRightIds).size !== correctRightIds.length ||
          configuredRightIds.some((id) => !correctRightIds.includes(id))
        ) {
          context.addIssue({
            code: 'custom',
            path: ['questions'],
            message: 'Matching result must expose each correct target once.',
          })
        }
      }
    }
  })

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
export type LearningLabelDocument = z.infer<typeof learningLabelDocumentSchema>
export type LearningLabelMark = z.infer<typeof learningLabelMarkSchema>
export type GapLearningDocument = z.infer<typeof gapPromptSchema>
export type GapPromptParagraph = z.infer<typeof gapPromptParagraphSchema>
