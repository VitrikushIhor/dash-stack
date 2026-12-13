import { z } from 'zod'
import {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  INLINE_MARK,
  LEARNING_DOCUMENT_LIMITS,
  MATCHING_LIMITS,
  MAX_INLINE_MARKS,
  MAX_LEARNING_GROUPS,
  MAX_LEARNING_QUESTIONS,
  QUESTION_KIND,
} from './learning-question-constants'
import {
  MAX_TEXT_ANSWER_ALTERNATIVES,
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
} from './learning-text-answer'

const inlineMarkSchema = z.object({ type: z.enum(INLINE_MARK) }).strict()
const textNodeSchema = z
  .object({
    type: z.literal('text'),
    text: z.string(),
    marks: z.array(inlineMarkSchema).max(MAX_INLINE_MARKS).optional(),
  })
  .strict()
  .superRefine((node, context) => {
    const markTypes = node.marks?.map(({ type }) => type) ?? []
    if (new Set(markTypes).size !== markTypes.length) {
      context.addIssue({
        code: 'custom',
        path: ['marks'],
        message: 'Text node marks must be unique.',
      })
    }
  })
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
  .superRefine(addDocumentLimitIssues)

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
  .superRefine(addDocumentLimitIssues)

type GapPromptDocument = z.infer<typeof gapPromptSchema>
type GapPromptBlock = GapPromptDocument['content'][number]

// Every document, block, list item, paragraph and inline node counts as one node.
const OWN_NODE_COUNT = 1

function paragraphNodeCount(paragraph: { content: readonly unknown[] }) {
  return OWN_NODE_COUNT + paragraph.content.length
}

function blockNodeCount(block: GapPromptBlock): number {
  if (block.type === 'paragraph') return paragraphNodeCount(block)
  return block.content.reduce(
    (count, item) =>
      count +
      OWN_NODE_COUNT +
      item.content.reduce(
        (paragraphs, paragraph) => paragraphs + paragraphNodeCount(paragraph),
        0
      ),
    OWN_NODE_COUNT
  )
}

function documentNodeCount(document: GapPromptDocument): number {
  return document.content.reduce(
    (count, block) => count + blockNodeCount(block),
    OWN_NODE_COUNT
  )
}

function serializedByteLength(document: GapPromptDocument): number {
  return new TextEncoder().encode(JSON.stringify(document)).byteLength
}

// A plain LearningDocument is structurally a gap prompt without gaps or lists.
function addDocumentLimitIssues(
  document: GapPromptDocument,
  context: z.RefinementCtx
): void {
  // Like the backend, report the node limit first and skip serializing
  // a document that is already rejected.
  if (documentNodeCount(document) > LEARNING_DOCUMENT_LIMITS.MAX_NODES) {
    context.addIssue({
      code: 'custom',
      message: `Learning documents may contain at most ${LEARNING_DOCUMENT_LIMITS.MAX_NODES} nodes.`,
    })
    return
  }
  if (
    serializedByteLength(document) >
    LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES
  )
    context.addIssue({
      code: 'custom',
      message: `Learning documents may not exceed ${LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES} serialized bytes.`,
    })
}

export function gapPromptParagraphs(
  prompt: z.infer<typeof gapPromptSchema>
): z.infer<typeof gapPromptParagraphSchema>[] {
  return prompt.content.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.content.flatMap((item) => item.content)
  )
}

export function gapIdsFromDocument(
  prompt: z.infer<typeof gapPromptSchema>
): string[] {
  return gapPromptParagraphs(prompt).flatMap((paragraph) =>
    paragraph.content.flatMap((node) =>
      node.type === 'gap' ? [node.gapId] : []
    )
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
  .max(CHOICE_OPTION_LIMITS.MAX)
  .superRefine((options, context) => {
    if (
      new Set(options.map((option) => option.optionId)).size !== options.length
    )
      context.addIssue({
        code: 'custom',
        message: 'Option IDs must be unique.',
      })
  })

const multipleChoicePlayerOptionsSchema = learningOptionsSchema.min(
  CHOICE_OPTION_LIMITS.MIN
)

const optionIdsSchema = z
  .array(z.string().min(1))
  .max(CHOICE_OPTION_LIMITS.MAX)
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
    kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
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
    kind: z.literal(QUESTION_KIND.TEXT),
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
    kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
    prompt: documentSchema,
    configuration: z.object({ options: learningOptionsSchema }).strict(),
    solution: z
      .object({ correctOptionIds: z.array(z.string().min(1)) })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const textGapDefinitionSchema = z
  .object({ gapId: z.string().min(1), mode: z.literal(GAP_MODE.TEXT) })
  .strict()
const selectGapDefinitionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal(GAP_MODE.SELECT),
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
    mode: z.literal(GAP_MODE.TEXT),
    acceptedAnswers: z
      .array(textAlternativeSchema)
      .max(MAX_TEXT_ANSWER_ALTERNATIVES),
  })
  .strict()
const selectGapSolutionSchema = z
  .object({
    gapId: z.string().min(1),
    mode: z.literal(GAP_MODE.SELECT),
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
    kind: z.literal(QUESTION_KIND.GAPS),
    prompt: gapPromptSchema,
    configuration: z
      .object({ gaps: z.array(gapDefinitionSchema).max(GAP_LIMITS.MAX) })
      .strict(),
    solution: z
      .object({ gaps: z.array(gapSolutionSchema).max(GAP_LIMITS.MAX) })
      .strict(),
    explanation: documentSchema,
  })
  .strict()

const matchingElementSchema = z
  .object({ elementId: z.string().min(1), label: documentSchema })
  .strict()
const matchingElementsSchema = z
  .array(matchingElementSchema)
  .max(MATCHING_LIMITS.MAX_PAIRS)
const matchingPairSchema = z
  .object({ leftId: z.string().min(1), rightId: z.string().min(1) })
  .strict()
const matchingQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_KIND.MATCHING),
    prompt: documentSchema,
    configuration: z
      .object({ left: matchingElementsSchema, right: matchingElementsSchema })
      .strict(),
    solution: z
      .object({
        pairs: z.array(matchingPairSchema).max(MATCHING_LIMITS.MAX_PAIRS),
      })
      .strict(),
    explanation: documentSchema,
  })
  .strict()
  .superRefine((question, context) => addMatchingDraftIssues(question, context))

type MatchingElement = z.infer<typeof matchingElementSchema>

function elementIdsOf(elements: readonly MatchingElement[]): string[] {
  return elements.map(({ elementId }) => elementId)
}

function sharesElementIds(
  left: readonly MatchingElement[],
  right: readonly MatchingElement[]
): boolean {
  const rightIds = new Set(elementIdsOf(right))
  return left.some(({ elementId }) => rightIds.has(elementId))
}

function addMatchingDraftIssues(
  question: z.infer<typeof matchingQuestionSchema>,
  context: z.RefinementCtx
): void {
  const { left, right } = question.configuration
  const leftIds = elementIdsOf(left)
  const rightIds = elementIdsOf(right)
  if (!hasUniqueValues(leftIds) || !hasUniqueValues(rightIds))
    context.addIssue({
      code: 'custom',
      path: ['configuration'],
      message: 'Matching element IDs must be unique within each side.',
    })
  if (sharesElementIds(left, right))
    context.addIssue({
      code: 'custom',
      path: ['configuration'],
      message: 'Matching element IDs must be unique across both sides.',
    })
  const { pairs } = question.solution
  const referencesKnownElements = pairs.every(
    (pair) => leftIds.includes(pair.leftId) && rightIds.includes(pair.rightId)
  )
  const isOneToOne =
    hasUniqueValues(pairs.map(({ leftId }) => leftId)) &&
    hasUniqueValues(pairs.map(({ rightId }) => rightId))
  if (!referencesKnownElements || !isOneToOne)
    context.addIssue({
      code: 'custom',
      path: ['solution', 'pairs'],
      message:
        'Matching assignments must reference existing, unassigned elements.',
    })
}

const gapsPlayerDefinitionSchema = z.discriminatedUnion('mode', [
  textGapDefinitionSchema,
  z
    .object({
      gapId: z.string().min(1),
      mode: z.literal(GAP_MODE.SELECT),
      options: multipleChoicePlayerOptionsSchema,
    })
    .strict(),
])
const gapsPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.GAPS),
    prompt: gapPromptSchema,
    configuration: z
      .object({
        gaps: z
          .array(gapsPlayerDefinitionSchema)
          .min(GAP_LIMITS.MIN)
          .max(GAP_LIMITS.MAX),
      })
      .strict(),
  })
  .strict()
  .superRefine((question, context) => {
    const gapIds = question.configuration.gaps.map(({ gapId }) => gapId)
    if (!promptMatchesGapIds(gapIdsFromDocument(question.prompt), gapIds)) {
      context.addIssue({
        code: 'custom',
        message: 'Player prompt nodes must match the gap configuration.',
      })
    }
  })

const matchingPlayerElementsSchema = z
  .array(matchingElementSchema)
  .min(MATCHING_LIMITS.MIN_PAIRS)
  .max(MATCHING_LIMITS.MAX_PAIRS)
  .refine((elements) => hasUniqueValues(elementIdsOf(elements)), {
    message: 'Element IDs must be unique.',
  })
const matchingPlayerQuestionSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.MATCHING),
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
    const { left, right } = question.configuration
    if (sharesElementIds(left, right))
      context.addIssue({
        code: 'custom',
        path: ['configuration'],
        message: 'Matching element IDs must be unique across both sides.',
      })
    if (left.length !== right.length)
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
    questions: z.array(learningQuestionSchema).max(MAX_LEARNING_QUESTIONS),
  })
  .strict()

type GapsDraftQuestion = z.infer<typeof gapsQuestionSchema>
type GapDefinition = z.infer<typeof gapDefinitionSchema>
type GapSolution = z.infer<typeof gapSolutionSchema>

function hasUniqueValues(values: readonly string[]): boolean {
  return new Set(values).size === values.length
}

function promptMatchesGapIds(
  promptGapIds: readonly string[],
  gapIds: readonly string[]
): boolean {
  return (
    hasUniqueValues(gapIds) &&
    hasUniqueValues(promptGapIds) &&
    promptGapIds.length === gapIds.length &&
    promptGapIds.every((gapId) => gapIds.includes(gapId))
  )
}

function gapDefinitionIssue(
  definition: GapDefinition,
  solution: GapSolution | undefined
): string | null {
  if (!solution || solution.mode !== definition.mode)
    return 'Gap definitions and solutions must use the same IDs and modes.'
  if (definition.mode !== GAP_MODE.SELECT || solution.mode !== GAP_MODE.SELECT)
    return null
  const optionIds = new Set(definition.options.map(({ optionId }) => optionId))
  const hasValidCorrectOption =
    solution.correctOptionId === null || optionIds.has(solution.correctOptionId)
  return optionIds.size === definition.options.length && hasValidCorrectOption
    ? null
    : 'Selectable gaps need unique options and a valid correct option.'
}

function addGapsDraftIssues(
  question: GapsDraftQuestion,
  context: z.RefinementCtx
): void {
  const definitionIds = question.configuration.gaps.map(({ gapId }) => gapId)
  const solutionsById = new Map(
    question.solution.gaps.map(
      (solution) => [solution.gapId, solution] as const
    )
  )
  const hasOneSolutionPerGap =
    question.solution.gaps.length === definitionIds.length &&
    solutionsById.size === definitionIds.length
  if (
    !promptMatchesGapIds(gapIdsFromDocument(question.prompt), definitionIds) ||
    !hasOneSolutionPerGap
  ) {
    context.addIssue({
      code: 'custom',
      message:
        'Each gap needs one unique prompt node, definition and solution.',
    })
  }
  for (const definition of question.configuration.gaps) {
    const issue = gapDefinitionIssue(
      definition,
      solutionsById.get(definition.gapId)
    )
    if (issue) context.addIssue({ code: 'custom', message: issue })
  }
}

export const learningDraftSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z.array(learningGroupSchema).max(MAX_LEARNING_GROUPS),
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
      const issue = choiceDraftIssue(question)
      if (issue) context.addIssue({ code: 'custom', message: issue })
      if (question.kind === QUESTION_KIND.GAPS)
        addGapsDraftIssues(question, context)
    }
  })

type DraftQuestion = z.infer<typeof learningQuestionSchema>

function choiceDraftIssue(question: DraftQuestion): string | null {
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    const { options } = question.configuration
    const { correctOptionIds } = question.solution
    const optionIds = new Set(options.map(({ optionId }) => optionId))
    const isConsistent =
      optionIds.size === options.length &&
      hasUniqueValues(correctOptionIds) &&
      correctOptionIds.every((id) => optionIds.has(id))
    return isConsistent
      ? null
      : 'Options and correct option IDs must be unique and solutions must reference existing options.'
  }
  if (question.kind !== QUESTION_KIND.SINGLE_CHOICE) return null
  const optionIds = new Set(question.options.map(({ optionId }) => optionId))
  const { correctOptionId } = question.solution
  const isConsistent =
    optionIds.size === question.options.length &&
    (correctOptionId === null || optionIds.has(correctOptionId))
  return isConsistent
    ? null
    : 'Options must have unique IDs and the solution must reference an existing option.'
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

const resultPointsSchema = {
  isCorrect: z.boolean(),
  earnedPoints: z.union([z.literal(0), z.literal(1)]),
  maxPoints: z.literal(1),
}
const gapResultSchema = z.discriminatedUnion('mode', [
  z
    .object({
      gapId: z.string(),
      mode: z.literal(GAP_MODE.TEXT),
      text: z.string().nullable(),
      acceptedAnswers: z
        .array(textAlternativeSchema)
        .min(1)
        .max(MAX_TEXT_ANSWER_ALTERNATIVES),
      ...resultPointsSchema,
    })
    .strict(),
  z
    .object({
      gapId: z.string(),
      mode: z.literal(GAP_MODE.SELECT),
      selectedOptionId: z.string().nullable(),
      correctOptionId: z.string(),
      ...resultPointsSchema,
    })
    .strict(),
])
const gapsResultSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.GAPS),
    gaps: z.array(gapResultSchema),
    earnedPoints: z.number().int().nonnegative(),
    maxPoints: z.number().int().positive(),
    explanation: documentSchema.nullable(),
  })
  .strict()

type GapsPlayerQuestion = z.infer<typeof gapsPlayerQuestionSchema>
type GapsPlayerDefinition = GapsPlayerQuestion['configuration']['gaps'][number]
type GapResult = z.infer<typeof gapResultSchema>

function selectGapResultMatches(
  gap: Extract<GapResult, { mode: typeof GAP_MODE.SELECT }>,
  definition: Extract<GapsPlayerDefinition, { mode: typeof GAP_MODE.SELECT }>
): boolean {
  const optionIds = new Set(definition.options.map(({ optionId }) => optionId))
  return (
    optionIds.has(gap.correctOptionId) &&
    (gap.selectedOptionId === null || optionIds.has(gap.selectedOptionId))
  )
}

function gapResultMatches(
  gap: GapResult,
  definition: GapsPlayerDefinition | undefined
): boolean {
  if (!definition || definition.mode !== gap.mode) return false
  if (gap.isCorrect !== (gap.earnedPoints === 1)) return false
  if (gap.mode === GAP_MODE.SELECT && definition.mode === GAP_MODE.SELECT)
    return selectGapResultMatches(gap, definition)
  return true
}

function gapsResultMatchesQuestion(
  answer: z.infer<typeof gapsResultSchema>,
  question: GapsPlayerQuestion
): boolean {
  const definitions = new Map(
    question.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
  )
  const earnedPoints = sumEarnedPoints(answer.gaps)
  return (
    answer.gaps.length === definitions.size &&
    hasUniqueValues(answer.gaps.map(({ gapId }) => gapId)) &&
    answer.earnedPoints === earnedPoints &&
    answer.maxPoints === answer.gaps.length &&
    answer.gaps.every((gap) =>
      gapResultMatches(gap, definitions.get(gap.gapId))
    )
  )
}

const matchingResultSchema = z
  .object({
    questionId: z.string(),
    kind: z.literal(QUESTION_KIND.MATCHING),
    pairs: z.array(
      z
        .object({
          leftId: z.string(),
          selectedRightId: z.string().nullable(),
          correctRightId: z.string(),
          ...resultPointsSchema,
        })
        .strict()
    ),
    earnedPoints: z.number().int().nonnegative(),
    maxPoints: z.number().int().positive(),
    explanation: documentSchema.nullable(),
  })
  .strict()

type MatchingPlayerQuestion = z.infer<typeof matchingPlayerQuestionSchema>
type MatchingResult = z.infer<typeof matchingResultSchema>
type MatchingPairResult = MatchingResult['pairs'][number]

function sumEarnedPoints(items: readonly { earnedPoints: number }[]): number {
  return items.reduce((total, item) => total + item.earnedPoints, 0)
}

function matchingPairResultMatches(
  pair: MatchingPairResult,
  leftIds: ReadonlySet<string>,
  rightIds: ReadonlySet<string>
): boolean {
  const selectedIsKnown =
    pair.selectedRightId === null || rightIds.has(pair.selectedRightId)
  const isCorrect = pair.selectedRightId === pair.correctRightId
  return (
    leftIds.has(pair.leftId) &&
    rightIds.has(pair.correctRightId) &&
    selectedIsKnown &&
    pair.isCorrect === isCorrect &&
    pair.isCorrect === (pair.earnedPoints === 1)
  )
}

function matchingResultMatchesQuestion(
  answer: MatchingResult,
  question: MatchingPlayerQuestion
): boolean {
  const leftIds = new Set(elementIdsOf(question.configuration.left))
  const rightIds = new Set(elementIdsOf(question.configuration.right))
  const { pairs } = answer
  const selectedRightIds = pairs.flatMap(({ selectedRightId }) =>
    selectedRightId === null ? [] : [selectedRightId]
  )
  const correctRightIds = pairs.map(({ correctRightId }) => correctRightId)
  const hasOneResultPerLeftItem =
    pairs.length === leftIds.size &&
    hasUniqueValues(pairs.map(({ leftId }) => leftId))
  const exposesEachTargetOnce =
    correctRightIds.length === rightIds.size &&
    hasUniqueValues(correctRightIds) &&
    hasUniqueValues(selectedRightIds)
  const pointsAddUp =
    answer.earnedPoints === sumEarnedPoints(pairs) &&
    answer.maxPoints === pairs.length
  return (
    hasOneResultPerLeftItem &&
    exposesEachTargetOnce &&
    pointsAddUp &&
    pairs.every((pair) => matchingPairResultMatches(pair, leftIds, rightIds))
  )
}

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
            kind: z.literal(QUESTION_KIND.SINGLE_CHOICE),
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
            kind: z.literal(QUESTION_KIND.TEXT),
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
            kind: z.literal(QUESTION_KIND.MULTIPLE_CHOICE),
            selectedOptionIds: optionIdsSchema,
            correctOptionIds: optionIdsSchema.min(1),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
            explanation: documentSchema.nullable(),
          })
          .strict(),
        gapsResultSchema,
        matchingResultSchema,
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

      if (
        answer.kind === QUESTION_KIND.MATCHING &&
        question?.kind === QUESTION_KIND.MATCHING
      ) {
        if (!matchingResultMatchesQuestion(answer, question))
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'pairs'],
            message:
              'Matching result IDs, assignments and points must match the player question.',
          })
        return
      }
      if (
        answer.kind === QUESTION_KIND.GAPS &&
        question?.kind === QUESTION_KIND.GAPS
      ) {
        if (!gapsResultMatchesQuestion(answer, question)) {
          context.addIssue({
            code: 'custom',
            path: ['questions', index, 'gaps'],
            message:
              'Gaps result IDs and modes must match the player question.',
          })
        }
        return
      }
      if (
        answer.kind !== QUESTION_KIND.MULTIPLE_CHOICE ||
        question?.kind !== QUESTION_KIND.MULTIPLE_CHOICE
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
      const selectedOptionIds = new Set(answer.selectedOptionIds)
      const expectedCorrect =
        selectedOptionIds.size === answer.correctOptionIds.length &&
        answer.correctOptionIds.every((optionId) =>
          selectedOptionIds.has(optionId)
        )
      if (
        answer.isCorrect !== expectedCorrect ||
        answer.earnedPoints !== (expectedCorrect ? 1 : 0)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index],
          message:
            'Multiple-choice correctness and points must match the selected options.',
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
      }
    }
  })

export type LearningPlayerContent = z.infer<typeof playerContentSchema>
export type LearningResult = z.infer<typeof learningResultSchema>

export type LearningDocument = z.infer<typeof documentSchema>
export type LearningTextNode = z.infer<typeof textNodeSchema>
export type LearningInlineMark = z.infer<typeof inlineMarkSchema>
export type GapLearningDocument = z.infer<typeof gapPromptSchema>
export type GapPromptParagraph = z.infer<typeof gapPromptParagraphSchema>
