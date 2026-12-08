import { z } from 'zod'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  isPersistableTextAnswer,
  normalizeTextAnswer,
  tryCountTextAnswerGraphemes,
} from './learning-text-answer'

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

const learningIdentifierSchema = z
  .string()
  .refine(
    (identifier) =>
      identifier.trim().length > 0 && isPersistableTextAnswer(identifier)
  )

const gapNodeSchema = z
  .object({ type: z.literal('gap'), gapId: learningIdentifierSchema })
  .strict()
const gapInlineNodeSchema = z.discriminatedUnion('type', [
  textNodeSchema,
  gapNodeSchema,
])
const gapParagraphSchema = z
  .object({
    type: z.literal('paragraph'),
    content: z.array(gapInlineNodeSchema),
  })
  .strict()

const gapListItemSchema = z
  .object({
    type: z.literal('listItem'),
    content: z.array(gapParagraphSchema).min(1),
  })
  .strict()
const gapListSchema = z
  .object({
    type: z.enum(['bulletList', 'orderedList']),
    content: z.array(gapListItemSchema).min(1),
  })
  .strict()
const gapPromptBlockSchema = z.discriminatedUnion('type', [
  gapParagraphSchema,
  gapListSchema,
])
const gapPromptSchema = z
  .object({
    schemaVersion: z.literal(1),
    type: z.literal('doc'),
    content: z.array(gapPromptBlockSchema),
  })
  .strict()

function gapPromptParagraphs(prompt: z.infer<typeof gapPromptSchema>) {
  return prompt.content.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.content.flatMap((item) => item.content)
  )
}

const learningOptionSchema = z
  .object({
    optionId: z.string().min(1),
    label: documentSchema,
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

const textAnswerSchema = z.string().superRefine((answer, context) => {
  if (!isPersistableTextAnswer(answer)) {
    context.addIssue({
      code: 'custom',
      message: 'Text answers contain unsupported Unicode characters.',
    })
  }
  const graphemeCount = tryCountTextAnswerGraphemes(answer)
  if (graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES) {
    context.addIssue({
      code: 'custom',
      message: `Text answers must be ${MAX_TEXT_ANSWER_GRAPHEMES} graphemes or fewer.`,
    })
  }
})

const draftTextGapDefinitionSchema = z
  .object({ gapId: learningIdentifierSchema, mode: z.literal('TEXT') })
  .strict()
const draftGapOptionSchema = z
  .object({
    optionId: learningIdentifierSchema,
    label: documentSchema,
  })
  .strict()
const draftSelectGapDefinitionSchema = z
  .object({
    gapId: learningIdentifierSchema,
    mode: z.literal('SELECT'),
    options: z.array(draftGapOptionSchema).max(10),
  })
  .strict()
const draftGapDefinitionSchema = z.discriminatedUnion('mode', [
  draftTextGapDefinitionSchema,
  draftSelectGapDefinitionSchema,
])
const draftTextGapSolutionSchema = z
  .object({
    gapId: learningIdentifierSchema,
    mode: z.literal('TEXT'),
    acceptedAnswers: z.array(textAnswerSchema).max(20),
  })
  .strict()
const draftSelectGapSolutionSchema = z
  .object({
    gapId: learningIdentifierSchema,
    mode: z.literal('SELECT'),
    correctOptionId: learningIdentifierSchema.nullable(),
  })
  .strict()
const draftGapSolutionSchema = z.discriminatedUnion('mode', [
  draftTextGapSolutionSchema,
  draftSelectGapSolutionSchema,
])

const draftMatchingElementSchema = z
  .object({ elementId: learningIdentifierSchema, label: documentSchema })
  .strict()
const draftMatchingElementsSchema = z
  .array(draftMatchingElementSchema)
  .max(20)
  .superRefine((elements, context) => {
    if (
      new Set(elements.map(({ elementId }) => elementId)).size !==
      elements.length
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Matching element IDs must be unique on each side.',
      })
    }
  })
const draftMatchingQuestionSchema = z
  .object({
    questionId: learningIdentifierSchema,
    kind: z.literal('MATCHING'),
    prompt: documentSchema,
    configuration: z
      .object({
        left: draftMatchingElementsSchema,
        right: draftMatchingElementsSchema,
      })
      .strict(),
    solution: z
      .object({
        pairs: z
          .array(
            z
              .object({
                leftId: learningIdentifierSchema,
                rightId: learningIdentifierSchema,
              })
              .strict()
          )
          .max(20),
      })
      .strict(),
    explanation: documentSchema,
  })
  .strict()
  .superRefine((question, context) => {
    const leftIds = new Set(
      question.configuration.left.map(({ elementId }) => elementId)
    )
    const rightIds = new Set(
      question.configuration.right.map(({ elementId }) => elementId)
    )
    const pairedLeftIds = question.solution.pairs.map(({ leftId }) => leftId)
    const pairedRightIds = question.solution.pairs.map(({ rightId }) => rightId)
    if (
      pairedLeftIds.some((id) => !leftIds.has(id)) ||
      pairedRightIds.some((id) => !rightIds.has(id)) ||
      new Set(pairedLeftIds).size !== pairedLeftIds.length ||
      new Set(pairedRightIds).size !== pairedRightIds.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['solution', 'pairs'],
        message:
          'Matching solutions must reference existing elements without reusing either side.',
      })
    }
  })

const textGapDefinitionSchema = z
  .object({ gapId: z.string().min(1), mode: z.literal('TEXT') })
  .strict()
const selectGapDefinitionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal('SELECT'),
    options: learningOptionsSchema.min(2),
  })
  .strict()
const gapDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  selectGapDefinitionSchema,
])
const textGapResultSchema = z
  .object({
    gapId: z.string(),
    mode: z.literal('TEXT'),
    text: textAnswerSchema.nullable(),
    acceptedAnswers: z.array(textAnswerSchema).min(1).max(20),
    isCorrect: z.boolean(),
    earnedPoints: z.union([z.literal(0), z.literal(1)]),
    maxPoints: z.literal(1),
  })
  .superRefine((gap, context) => {
    if (gap.text !== null && normalizeTextAnswer(gap.text) === '') {
      context.addIssue({
        code: 'custom',
        path: ['text'],
        message: 'Empty text answers must be returned as null.',
      })
    }
    const normalizedAccepted = gap.acceptedAnswers.map(normalizeTextAnswer)
    if (
      normalizedAccepted.some((answer) => answer.length === 0) ||
      new Set(normalizedAccepted).size !== normalizedAccepted.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['acceptedAnswers'],
        message:
          'Accepted text answers must be non-empty and unique after normalization.',
      })
    }
  })
  .strict()
const selectGapResultSchema = z
  .object({
    gapId: z.string(),
    mode: z.literal('SELECT'),
    selectedOptionId: z.string().nullable(),
    correctOptionId: z.string(),
    isCorrect: z.boolean(),
    earnedPoints: z.union([z.literal(0), z.literal(1)]),
    maxPoints: z.literal(1),
  })
  .strict()
const gapResultSchema = z.discriminatedUnion('mode', [
  textGapResultSchema,
  selectGapResultSchema,
])
const gapsPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal('GAPS'),
    prompt: gapPromptSchema,
    configuration: z
      .object({ gaps: z.array(gapDefinitionSchema).min(1).max(20) })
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

const matchingElementsSchema = z
  .array(
    z.object({ elementId: z.string().min(1), label: documentSchema }).strict()
  )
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
    questionId: z.string().min(1),
    kind: z.literal('MATCHING'),
    prompt: documentSchema,
    configuration: z
      .object({ left: matchingElementsSchema, right: matchingElementsSchema })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    if (
      question.configuration.left.length !== question.configuration.right.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['configuration', 'right'],
        message: 'Matching sides must have the same number of elements.',
      })
    }
  })

const matchingPairResultSchema = z
  .object({
    leftId: z.string().min(1),
    selectedRightId: z.string().min(1).nullable(),
    correctRightId: z.string().min(1),
    isCorrect: z.boolean(),
    earnedPoints: z.union([z.literal(0), z.literal(1)]),
    maxPoints: z.literal(1),
  })
  .strict()

const matchingResultQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal('MATCHING'),
    pairs: z.array(matchingPairResultSchema).min(2).max(20),
    earnedPoints: z.number().int().nonnegative(),
    maxPoints: z.number().int().positive(),
    explanation: documentSchema.nullable(),
  })
  .strict()
  .superRefine((result, context) => {
    const leftIds = result.pairs.map(({ leftId }) => leftId)
    const rightIds = result.pairs.map(({ correctRightId }) => correctRightId)
    const selectedRightIds = result.pairs.flatMap(({ selectedRightId }) =>
      selectedRightId === null ? [] : [selectedRightId]
    )
    if (
      new Set(leftIds).size !== leftIds.length ||
      new Set(rightIds).size !== rightIds.length ||
      new Set(selectedRightIds).size !== selectedRightIds.length ||
      result.pairs.some(
        (pair) =>
          pair.isCorrect !== (pair.selectedRightId === pair.correctRightId) ||
          pair.earnedPoints !== (pair.isCorrect ? 1 : 0)
      ) ||
      result.earnedPoints !==
        result.pairs.reduce((total, pair) => total + pair.earnedPoints, 0) ||
      result.maxPoints !== result.pairs.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['pairs'],
        message: 'Matching results must contain unique, consistent pairs.',
      })
    }
  })
export const learningQuestionSchema = z.discriminatedUnion('kind', [
  z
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
    .strict(),
  z
    .object({
      questionId: z.string().min(1),
      kind: z.literal('MULTIPLE_CHOICE'),
      prompt: documentSchema,
      configuration: z
        .object({ options: z.array(learningOptionSchema).max(10) })
        .strict(),
      solution: z
        .object({ correctOptionIds: z.array(z.string().min(1)).max(10) })
        .strict(),
      explanation: documentSchema,
    })
    .strict(),
  z
    .object({
      questionId: z.string().min(1),
      kind: z.literal('TEXT'),
      prompt: documentSchema,
      configuration: z.object({}).strict(),
      solution: z
        .object({ acceptedAnswers: z.array(textAnswerSchema).max(20) })
        .strict(),
      explanation: documentSchema,
    })
    .strict(),
  z
    .object({
      questionId: z.string().min(1),
      kind: z.literal('GAPS'),
      prompt: gapPromptSchema,
      configuration: z
        .object({ gaps: z.array(draftGapDefinitionSchema).max(20) })
        .strict(),
      solution: z
        .object({ gaps: z.array(draftGapSolutionSchema).max(20) })
        .strict(),
      explanation: documentSchema,
    })
    .strict(),
  draftMatchingQuestionSchema,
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
      if (question.kind === 'TEXT' || question.kind === 'MATCHING') continue
      if (question.kind === 'GAPS') {
        const definitions = question.configuration.gaps
        const solutions = question.solution.gaps
        const definitionIds = definitions.map(({ gapId }) => gapId)
        const promptIds = gapPromptParagraphs(question.prompt).flatMap(
          ({ content }) =>
            content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : []))
        )
        const solutionIds = solutions.map(({ gapId }) => gapId)
        if (
          new Set(definitionIds).size !== definitionIds.length ||
          new Set(promptIds).size !== promptIds.length ||
          new Set(solutionIds).size !== solutionIds.length ||
          !sameIds(promptIds, definitionIds) ||
          !sameIds(solutionIds, definitionIds)
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Gap prompt nodes, definitions and solutions must have matching unique IDs.',
          })
        }
        for (const definition of definitions) {
          const solution = solutions.find(
            (candidate) => candidate.gapId === definition.gapId
          )
          if (!solution || solution.mode !== definition.mode) {
            context.addIssue({
              code: 'custom',
              message: 'Gap definitions and solutions must use matching modes.',
            })
            continue
          }
          if (definition.mode === 'SELECT') {
            const optionIds = definition.options.map(({ optionId }) => optionId)
            if (
              new Set(optionIds).size !== optionIds.length ||
              (solution.mode === 'SELECT' &&
                solution.correctOptionId !== null &&
                !optionIds.includes(solution.correctOptionId))
            ) {
              context.addIssue({
                code: 'custom',
                message:
                  'Selectable gaps need unique options and a solution that references one of them.',
              })
            }
          }
        }
        continue
      }
      const options =
        question.kind === 'SINGLE_CHOICE'
          ? question.options
          : question.configuration.options
      const optionIds = new Set(options.map((option) => option.optionId))
      const correctOptionIds =
        question.kind === 'SINGLE_CHOICE'
          ? question.solution.correctOptionId === null
            ? []
            : [question.solution.correctOptionId]
          : question.solution.correctOptionIds
      if (
        optionIds.size !== options.length ||
        new Set(correctOptionIds).size !== correctOptionIds.length ||
        correctOptionIds.some((optionId) => !optionIds.has(optionId))
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Options must have unique IDs and the solution must reference an existing option.',
        })
      }
    }
  })

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id) => right.includes(id))
}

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
              gapsPlayerQuestionSchema,
              matchingPlayerQuestionSchema,
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('MULTIPLE_CHOICE'),
                  prompt: documentSchema,
                  options: learningOptionsSchema.min(2),
                })
                .strict(),
              z
                .object({
                  questionId: z.string(),
                  kind: z.literal('TEXT'),
                  prompt: documentSchema,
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
    const questionIds = new Set<string>()
    content.groups.forEach((group, groupIndex) => {
      group.questions.forEach((question, questionIndex) => {
        if (questionIds.has(question.questionId)) {
          context.addIssue({
            code: 'custom',
            path: [
              'groups',
              groupIndex,
              'questions',
              questionIndex,
              'questionId',
            ],
            message: 'Player question IDs must be unique.',
          })
        }
        questionIds.add(question.questionId)
      })
    })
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
            kind: z.literal('GAPS'),
            gaps: z.array(gapResultSchema).min(1).max(20),
            earnedPoints: z.number().int().nonnegative(),
            maxPoints: z.number().int().positive(),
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
            kind: z.literal('TEXT'),
            text: textAnswerSchema.nullable(),
            acceptedAnswers: z.array(textAnswerSchema).min(1).max(20),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        matchingResultQuestionSchema,
      ])
    ),
  })
  .strict()
  .superRefine((result, context) => {
    const earnedPoints = result.questions.reduce(
      (total, question) => total + question.earnedPoints,
      0
    )
    const maxPoints = result.questions.reduce(
      (total, question) => total + question.maxPoints,
      0
    )
    if (
      result.score.earnedPoints !== earnedPoints ||
      result.score.maxPoints !== maxPoints ||
      result.score.percentage !== Math.round((earnedPoints / maxPoints) * 100)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['score'],
        message: 'Result score must match the question result totals.',
      })
    }

    const questionsById = new Map(
      result.content.groups
        .flatMap((group) => group.questions)
        .map((question) => [question.questionId, question] as const)
    )
    const answersById = new Map<string, (typeof result.questions)[number]>()
    result.questions.forEach((answer, index) => {
      if (answersById.has(answer.questionId)) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Each player question must have exactly one result.',
        })
        return
      }
      answersById.set(answer.questionId, answer)
      const question = questionsById.get(answer.questionId)
      if (!question) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'questionId'],
          message: 'Result kind and question must match player content.',
        })
        return
      }
      validateQuestionResult(answer, question, index, context)
    })
    for (const questionId of questionsById.keys()) {
      if (!answersById.has(questionId)) {
        context.addIssue({
          code: 'custom',
          path: ['questions'],
          message: 'Each player question must have exactly one result.',
        })
      }
    }
  })

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>

function validateQuestionResult(
  answer: LearningResult['questions'][number],
  question: LearningPlayerContent['groups'][number]['questions'][number],
  index: number,
  context: z.RefinementCtx
) {
  if (answer.kind !== question.kind) {
    addResultIssue(context, index, 'questionId')
    return
  }

  switch (question.kind) {
    case 'SINGLE_CHOICE':
      if (answer.kind === 'SINGLE_CHOICE')
        validateSingleChoiceResult(answer, question, index, context)
      return
    case 'MULTIPLE_CHOICE':
      if (answer.kind === 'MULTIPLE_CHOICE')
        validateMultipleChoiceResult(answer, question, index, context)
      return
    case 'TEXT':
      if (answer.kind === 'TEXT') validateTextResult(answer, index, context)
      return
    case 'GAPS':
      if (answer.kind === 'GAPS')
        validateGapsResult(answer, question, index, context)
      return
    case 'MATCHING':
      if (answer.kind === 'MATCHING')
        validateMatchingResult(answer, question, index, context)
  }
}

function validateSingleChoiceResult(
  answer: Extract<
    LearningResult['questions'][number],
    { kind: 'SINGLE_CHOICE' }
  >,
  question: Extract<
    LearningPlayerContent['groups'][number]['questions'][number],
    { kind: 'SINGLE_CHOICE' }
  >,
  index: number,
  context: z.RefinementCtx
) {
  const optionIds = new Set(question.options.map((option) => option.optionId))
  if (
    (answer.selectedOptionId !== null &&
      !optionIds.has(answer.selectedOptionId)) ||
    !optionIds.has(answer.correctOptionId)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['questions', index],
      message: 'Single-choice result IDs must match player options.',
    })
  }
}

function validateMultipleChoiceResult(
  answer: Extract<
    LearningResult['questions'][number],
    { kind: 'MULTIPLE_CHOICE' }
  >,
  question: Extract<
    LearningPlayerContent['groups'][number]['questions'][number],
    { kind: 'MULTIPLE_CHOICE' }
  >,
  index: number,
  context: z.RefinementCtx
) {
  const optionIds = new Set(question.options.map((option) => option.optionId))
  const resultIds = [...answer.selectedOptionIds, ...answer.correctOptionIds]
  if (resultIds.some((optionId) => !optionIds.has(optionId))) {
    context.addIssue({
      code: 'custom',
      path: ['questions', index],
      message: 'Multiple-choice result IDs must match player options.',
    })
  }
}

function validateTextResult(
  answer: Extract<LearningResult['questions'][number], { kind: 'TEXT' }>,
  index: number,
  context: z.RefinementCtx
) {
  const normalizedAcceptedAnswers =
    answer.acceptedAnswers.map(normalizeTextAnswer)
  if (answer.text !== null && normalizeTextAnswer(answer.text) === '') {
    context.addIssue({
      code: 'custom',
      path: ['questions', index, 'text'],
      message: 'Empty text answers must be returned as null.',
    })
  }
  if (
    normalizedAcceptedAnswers.some((accepted) => accepted.length === 0) ||
    new Set(normalizedAcceptedAnswers).size !== normalizedAcceptedAnswers.length
  ) {
    context.addIssue({
      code: 'custom',
      path: ['questions', index, 'acceptedAnswers'],
      message:
        'Accepted text answers must be non-empty and unique after normalization.',
    })
  }
}

function validateGapsResult(
  answer: Extract<LearningResult['questions'][number], { kind: 'GAPS' }>,
  question: Extract<
    LearningPlayerContent['groups'][number]['questions'][number],
    { kind: 'GAPS' }
  >,
  index: number,
  context: z.RefinementCtx
) {
  const definitions = new Map(
    question.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
  )
  const hasInvalidGap = answer.gaps.some((gap) => {
    const definition = definitions.get(gap.gapId)
    return (
      !definition ||
      definition.mode !== gap.mode ||
      !isGapResultConsistent(gap, definition)
    )
  })
  const hasInvalidTotals =
    answer.gaps.length !== definitions.size ||
    new Set(answer.gaps.map(({ gapId }) => gapId)).size !==
      answer.gaps.length ||
    answer.earnedPoints !==
      answer.gaps.reduce((total, gap) => total + gap.earnedPoints, 0) ||
    answer.maxPoints !== answer.gaps.length
  if (hasInvalidGap || hasInvalidTotals) {
    context.addIssue({
      code: 'custom',
      path: ['questions', index, 'gaps'],
      message: 'Gaps result IDs and modes must match player question.',
    })
  }
}

function isGapResultConsistent(
  answer: Extract<
    LearningResult['questions'][number],
    { kind: 'GAPS' }
  >['gaps'][number],
  definition: Extract<
    LearningPlayerContent['groups'][number]['questions'][number],
    { kind: 'GAPS' }
  >['configuration']['gaps'][number]
): boolean {
  if (answer.isCorrect !== (answer.earnedPoints === 1)) return false
  if (answer.mode === 'TEXT') {
    return (
      answer.isCorrect ===
      (answer.text !== null &&
        answer.acceptedAnswers.some(
          (accepted) =>
            normalizeTextAnswer(accepted) ===
            normalizeTextAnswer(answer.text ?? '')
        ))
    )
  }
  if (definition.mode !== 'SELECT') return false
  return (
    answer.isCorrect === (answer.selectedOptionId === answer.correctOptionId) &&
    definition.options.some(
      (option) => option.optionId === answer.correctOptionId
    ) &&
    (answer.selectedOptionId === null ||
      definition.options.some(
        (option) => option.optionId === answer.selectedOptionId
      ))
  )
}

function validateMatchingResult(
  answer: Extract<LearningResult['questions'][number], { kind: 'MATCHING' }>,
  question: Extract<
    LearningPlayerContent['groups'][number]['questions'][number],
    { kind: 'MATCHING' }
  >,
  index: number,
  context: z.RefinementCtx
) {
  const leftIds = new Set(
    question.configuration.left.map(({ elementId }) => elementId)
  )
  const rightIds = new Set(
    question.configuration.right.map(({ elementId }) => elementId)
  )
  const hasUnknownPairId = answer.pairs.some(
    (pair) =>
      !leftIds.has(pair.leftId) ||
      !rightIds.has(pair.correctRightId) ||
      (pair.selectedRightId !== null && !rightIds.has(pair.selectedRightId))
  )
  if (answer.pairs.length !== leftIds.size || hasUnknownPairId) {
    context.addIssue({
      code: 'custom',
      path: ['questions', index, 'pairs'],
      message: 'Matching result IDs must match the player question.',
    })
  }
}

function addResultIssue(
  context: z.RefinementCtx,
  index: number,
  field: string
) {
  context.addIssue({
    code: 'custom',
    path: ['questions', index, field],
    message: 'Result kind and question must match player content.',
  })
}
