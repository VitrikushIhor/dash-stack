import {
  type GapPromptParagraph,
  type LearningGroup,
  type LearningQuestion,
} from './learning-content.schema'
import { GAP_MODE, QUESTION_KIND } from './learning-question-constants'
import { type MatchingQuestion } from './learning-question-factories'

export function duplicateQuestion(
  question: LearningQuestion
): LearningQuestion {
  if (question.kind === QUESTION_KIND.TEXT) {
    return { ...structuredClone(question), questionId: crypto.randomUUID() }
  }
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    const optionIds = new Map(
      question.configuration.options.map(
        (option) => [option.optionId, crypto.randomUUID()] as const
      )
    )
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      configuration: {
        options: question.configuration.options.map((option) => ({
          ...structuredClone(option),
          optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
        })),
      },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.flatMap((id) => {
          const duplicateId = optionIds.get(id)
          return duplicateId ? [duplicateId] : []
        }),
      },
    }
  }
  if (question.kind === QUESTION_KIND.GAPS)
    return duplicateGapsQuestion(question)
  if (question.kind === QUESTION_KIND.MATCHING)
    return duplicateMatchingQuestion(question)
  const optionIds = new Map(
    question.options.map(
      (option) => [option.optionId, crypto.randomUUID()] as const
    )
  )
  const correctOptionId = question.solution.correctOptionId
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    options: question.options.map((option) => ({
      ...structuredClone(option),
      optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
    })),
    solution: {
      correctOptionId: correctOptionId
        ? (optionIds.get(correctOptionId) ?? null)
        : null,
    },
  }
}

type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>

type GapDefinition = GapsQuestion['configuration']['gaps'][number]

type GapSolution = GapsQuestion['solution']['gaps'][number]

function gapOptionKey(gapId: string, optionId: string): string {
  return JSON.stringify([gapId, optionId])
}

function duplicateGapsQuestion(question: GapsQuestion): GapsQuestion {
  const gapIds = new Map(
    question.configuration.gaps.map(
      ({ gapId }) => [gapId, crypto.randomUUID()] as const
    )
  )
  const optionIds = new Map(
    question.configuration.gaps.flatMap((gap) =>
      gap.mode === GAP_MODE.SELECT
        ? gap.options.map(
            ({ optionId }) =>
              [gapOptionKey(gap.gapId, optionId), crypto.randomUUID()] as const
          )
        : []
    )
  )
  const newGapId = (gapId: string) => gapIds.get(gapId) ?? crypto.randomUUID()
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    prompt: {
      ...structuredClone(question.prompt),
      content: question.prompt.content.map((block) =>
        block.type === 'paragraph'
          ? remapGapParagraph(block, gapIds)
          : {
              ...block,
              content: block.content.map((item) => ({
                ...item,
                content: item.content.map((paragraph) =>
                  remapGapParagraph(paragraph, gapIds)
                ),
              })),
            }
      ),
    },
    configuration: {
      gaps: question.configuration.gaps.map((gap) =>
        duplicateGapDefinition(gap, newGapId(gap.gapId), optionIds)
      ),
    },
    solution: {
      gaps: question.solution.gaps.map((solution) =>
        duplicateGapSolution(solution, newGapId(solution.gapId), optionIds)
      ),
    },
  }
}

function duplicateGapDefinition(
  gap: GapDefinition,
  gapId: string,
  optionIds: ReadonlyMap<string, string>
): GapDefinition {
  if (gap.mode === GAP_MODE.TEXT) return { ...structuredClone(gap), gapId }
  return {
    ...structuredClone(gap),
    gapId,
    options: gap.options.map((option) => ({
      ...structuredClone(option),
      optionId:
        optionIds.get(gapOptionKey(gap.gapId, option.optionId)) ??
        crypto.randomUUID(),
    })),
  }
}

function duplicateGapSolution(
  solution: GapSolution,
  gapId: string,
  optionIds: ReadonlyMap<string, string>
): GapSolution {
  if (solution.mode === GAP_MODE.TEXT)
    return { ...structuredClone(solution), gapId }
  const { correctOptionId } = solution
  return {
    ...structuredClone(solution),
    gapId,
    correctOptionId:
      correctOptionId === null
        ? null
        : (optionIds.get(gapOptionKey(solution.gapId, correctOptionId)) ??
          null),
  }
}

function duplicateMatchingQuestion(
  question: MatchingQuestion
): MatchingQuestion {
  const newIds = new Map(
    [...question.configuration.left, ...question.configuration.right].map(
      ({ elementId }) => [elementId, crypto.randomUUID()] as const
    )
  )
  const remap = (elements: MatchingQuestion['configuration']['left']) =>
    elements.map((element) => ({
      ...structuredClone(element),
      elementId: newIds.get(element.elementId) ?? crypto.randomUUID(),
    }))
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    configuration: {
      left: remap(question.configuration.left),
      right: remap(question.configuration.right),
    },
    solution: {
      pairs: question.solution.pairs.flatMap((pair) => {
        const leftId = newIds.get(pair.leftId)
        const rightId = newIds.get(pair.rightId)
        return leftId && rightId ? [{ leftId, rightId }] : []
      }),
    },
  }
}

function remapGapParagraph(
  paragraph: GapPromptParagraph,
  gapIds: ReadonlyMap<string, string>
): GapPromptParagraph {
  return {
    ...paragraph,
    content: paragraph.content.map((node) =>
      node.type === 'gap'
        ? { ...node, gapId: gapIds.get(node.gapId) ?? crypto.randomUUID() }
        : node
    ),
  }
}

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
