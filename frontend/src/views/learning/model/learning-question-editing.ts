import {
  type GapLearningDocument,
  type LearningDocument,
  type LearningQuestion,
  documentFromText,
  stripGapNodes,
  textFromDocument,
} from './learning-content'
import { GAP_MODE, QUESTION_KIND } from './learning-question-constants'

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
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return (
        question.solution.correctOptionIds.length > 0 ||
        hasOptionText(question.configuration.options)
      )
    case QUESTION_KIND.SINGLE_CHOICE:
      return (
        question.solution.correctOptionId !== null ||
        hasOptionText(question.options)
      )
  }
}

function hasOptionText(
  options: readonly { label: LearningDocument }[]
): boolean {
  return options.some((option) => textFromDocument(option.label).length > 0)
}

function emptyOptions() {
  return [
    { optionId: crypto.randomUUID(), label: documentFromText('') },
    { optionId: crypto.randomUUID(), label: documentFromText('') },
  ]
}

function toGapPrompt(document: LearningDocument): GapLearningDocument {
  return document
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
        prompt:
          current.kind === QUESTION_KIND.GAPS
            ? current.prompt
            : toGapPrompt(current.prompt),
        configuration: { gaps: [] },
        solution: { gaps: [] },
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
        configuration: { options: emptyOptions() },
        solution: { correctOptionIds: [] },
      }
    case QUESTION_KIND.SINGLE_CHOICE:
      return {
        ...shared,
        kind,
        prompt: plainPrompt,
        options: emptyOptions(),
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
  return {
    ...question,
    options: question.options.filter((option) => option.optionId !== optionId),
    solution:
      question.solution.correctOptionId === optionId
        ? { correctOptionId: null }
        : question.solution,
  }
}
