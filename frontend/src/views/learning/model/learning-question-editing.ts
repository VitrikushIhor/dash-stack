import {
  type LearningDocument,
  type LearningQuestion,
  createEmptyMatchingConfiguration,
  createEmptyOptions,
  stripGapNodes,
  textFromDocument,
} from './learning-content'
import {
  GAP_MODE,
  MATCHING_SIDE,
  QUESTION_KIND,
} from './learning-question-constants'

type QuestionKind = (typeof QUESTION_KIND)[keyof typeof QUESTION_KIND]

export function isQuestionKind(value: string): value is QuestionKind {
  return Object.values<string>(QUESTION_KIND).includes(value)
}

export function hasTypeSpecificContent(question: LearningQuestion): boolean {
  switch (question.kind) {
    case QUESTION_KIND.TEXT:
      return question.solution.acceptedAnswers.some(
        (answer) => answer.length > 0
      )
    case QUESTION_KIND.GAPS:
      return question.configuration.gaps.length > 0
    case QUESTION_KIND.MATCHING:
      return (
        question.solution.pairs.length > 0 ||
        hasLabelText(question.configuration.left) ||
        hasLabelText(question.configuration.right)
      )
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return (
        question.solution.correctOptionIds.length > 0 ||
        hasLabelText(question.configuration.options)
      )
    case QUESTION_KIND.SINGLE_CHOICE:
      return (
        question.solution.correctOptionId !== null ||
        hasLabelText(question.options)
      )
  }
}

function hasLabelText(
  options: readonly { label: LearningDocument }[]
): boolean {
  return options.some((option) => textFromDocument(option.label).length > 0)
}

export function convertQuestionKind(
  current: LearningQuestion,
  kind: QuestionKind
): LearningQuestion {
  const shared = {
    questionId: current.questionId,
    explanation: current.explanation,
  }
  const plainPrompt =
    current.kind === QUESTION_KIND.GAPS
      ? stripGapNodes(current.prompt)
      : current.prompt
  switch (kind) {
    case QUESTION_KIND.GAPS:
      return {
        ...shared,
        kind,
        prompt: current.prompt,
        configuration: { gaps: [] },
        solution: { gaps: [] },
      }
    case QUESTION_KIND.MATCHING:
      return {
        ...shared,
        kind,
        prompt: plainPrompt,
        configuration: createEmptyMatchingConfiguration(),
        solution: { pairs: [] },
      }
    case QUESTION_KIND.TEXT:
      return {
        ...shared,
        kind,
        prompt: plainPrompt,
        configuration: {},
        solution: { acceptedAnswers: [''] },
      }
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return {
        ...shared,
        kind,
        prompt: plainPrompt,
        configuration: { options: createEmptyOptions() },
        solution: { correctOptionIds: [] },
      }
    case QUESTION_KIND.SINGLE_CHOICE:
      return {
        ...shared,
        kind,
        prompt: plainPrompt,
        options: createEmptyOptions(),
        solution: { correctOptionId: null },
      }
  }
}

type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type GapDefinition = GapsQuestion['configuration']['gaps'][number]
type SelectGapDefinition = Extract<
  GapDefinition,
  { mode: typeof GAP_MODE.SELECT }
>

function isSelectGapWithOption(
  gap: GapDefinition,
  optionId: string
): gap is SelectGapDefinition {
  return (
    gap.mode === GAP_MODE.SELECT &&
    gap.options.some((option) => option.optionId === optionId)
  )
}

function removeGapOption(
  question: GapsQuestion,
  optionId: string
): GapsQuestion {
  const owner = question.configuration.gaps.find((gap) =>
    isSelectGapWithOption(gap, optionId)
  )
  if (!owner) return question
  return {
    ...question,
    configuration: {
      gaps: question.configuration.gaps.map((gap) =>
        gap.gapId === owner.gapId && gap.mode === GAP_MODE.SELECT
          ? {
              ...gap,
              options: gap.options.filter(
                (option) => option.optionId !== optionId
              ),
            }
          : gap
      ),
    },
    solution: {
      gaps: question.solution.gaps.map((solution) =>
        solution.gapId === owner.gapId &&
        solution.mode === GAP_MODE.SELECT &&
        solution.correctOptionId === optionId
          ? { ...solution, correctOptionId: null }
          : solution
      ),
    },
  }
}

export function removeLearningOption(
  question: LearningQuestion,
  optionId: string
): LearningQuestion {
  if (question.kind === QUESTION_KIND.TEXT) return question
  if (question.kind === QUESTION_KIND.GAPS)
    return removeGapOption(question, optionId)
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    return {
      ...question,
      configuration: {
        options: question.configuration.options.filter(
          (option) => option.optionId !== optionId
        ),
      },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.filter(
          (correctOptionId) => correctOptionId !== optionId
        ),
      },
    }
  }
  if (question.kind === QUESTION_KIND.MATCHING) return question
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}

type MatchingQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MATCHING }
>
type MatchingSide = (typeof MATCHING_SIDE)[keyof typeof MATCHING_SIDE]
type MatchingElement = MatchingQuestion['configuration']['left'][number]
type MatchingPair = MatchingQuestion['solution']['pairs'][number]

const PAIR_KEY_BY_SIDE = {
  [MATCHING_SIDE.LEFT]: 'leftId',
  [MATCHING_SIDE.RIGHT]: 'rightId',
} as const satisfies Record<MatchingSide, keyof MatchingPair>

export function updateMatchingSide(
  question: MatchingQuestion,
  side: MatchingSide,
  update: (elements: MatchingElement[]) => MatchingElement[]
): MatchingQuestion {
  return {
    ...question,
    configuration: {
      ...question.configuration,
      [side]: update(question.configuration[side]),
    },
  }
}

export function removeMatchingElement(
  question: MatchingQuestion,
  side: MatchingSide,
  elementId: string
): MatchingQuestion {
  const pairKey = PAIR_KEY_BY_SIDE[side]
  const updated = updateMatchingSide(question, side, (elements) =>
    elements.filter((element) => element.elementId !== elementId)
  )
  return {
    ...updated,
    solution: {
      pairs: question.solution.pairs.filter(
        (pair) => pair[pairKey] !== elementId
      ),
    },
  }
}

/** Pairs a left item with a right item; `null` clears the pair. */
export function assignMatchingPair(
  question: MatchingQuestion,
  leftId: string,
  rightId: string | null
): MatchingQuestion {
  const isTakenElsewhere = question.solution.pairs.some(
    (pair) => pair.leftId !== leftId && pair.rightId === rightId
  )
  if (rightId !== null && isTakenElsewhere) return question
  const pairs = question.solution.pairs.filter((pair) => pair.leftId !== leftId)
  return {
    ...question,
    solution: {
      pairs: rightId === null ? pairs : [...pairs, { leftId, rightId }],
    },
  }
}
