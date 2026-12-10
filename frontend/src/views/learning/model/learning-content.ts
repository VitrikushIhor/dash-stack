import type {
  LearningDocument,
  LearningDraft,
  LearningGroup,
  LearningQuestion,
} from './learning-content.schema'
import { QUESTION_KIND } from './learning-question-constants'

export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
} from './learning-content.schema'

export type LearningAnswerValue = string | string[]

const emptyDocument = () => ({
  schemaVersion: 1 as const,
  type: 'doc' as const,
  content: [],
})

export function documentFromText(value: string) {
  return {
    schemaVersion: 1 as const,
    type: 'doc' as const,
    content:
      value.length === 0
        ? []
        : value.split(/\r?\n/u).map((line) => ({
            type: 'paragraph' as const,
            content:
              line.length > 0 ? [{ type: 'text' as const, text: line }] : [],
          })),
  }
}

export function textFromDocument(document: LearningDocument): string {
  return document.content
    .map((paragraph) => paragraph.content.map((node) => node.text).join(''))
    .join('\n')
}

export function createEmptyQuestion(): LearningQuestion {
  const firstOptionId = crypto.randomUUID()
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.SINGLE_CHOICE,
    prompt: emptyDocument(),
    options: [
      { optionId: firstOptionId, label: emptyDocument() },
      { optionId: crypto.randomUUID(), label: emptyDocument() },
    ],
    solution: { correctOptionId: null },
    explanation: emptyDocument(),
  }
}

export function createEmptyTextQuestion(): LearningQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.TEXT,
    prompt: emptyDocument(),
    configuration: {},
    solution: { acceptedAnswers: [''] },
    explanation: emptyDocument(),
  }
}

export function createEmptyMultipleChoiceQuestion(): LearningQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.MULTIPLE_CHOICE,
    prompt: emptyDocument(),
    configuration: {
      options: [
        { optionId: crypto.randomUUID(), label: emptyDocument() },
        { optionId: crypto.randomUUID(), label: emptyDocument() },
      ],
    },
    solution: { correctOptionIds: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyGroup(): LearningGroup {
  return {
    groupId: crypto.randomUUID(),
    title: '',
    instruction: emptyDocument(),
    material: emptyDocument(),
    questions: [createEmptyQuestion()],
  }
}

export function createEmptyDraft(): LearningDraft {
  return {
    schemaVersion: 1,
    title: '',
    description: '',
    groups: [createEmptyGroup()],
  }
}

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

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
