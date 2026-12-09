import type {
  LearningDocument,
  LearningDraft,
  LearningGroup,
  LearningQuestion,
} from './learning-content.schema'

export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
} from './learning-content.schema'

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
    kind: 'SINGLE_CHOICE',
    prompt: emptyDocument(),
    options: [
      { optionId: firstOptionId, label: emptyDocument() },
      { optionId: crypto.randomUUID(), label: emptyDocument() },
    ],
    solution: { correctOptionId: null },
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
  if (question.kind === 'TEXT') {
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
    }
  }
  const options =
    question.kind === 'SINGLE_CHOICE'
      ? question.options
      : question.configuration.options
  const optionIds = new Map(
    options.map((option) => [option.optionId, crypto.randomUUID()] as const)
  )
  const duplicatedOptions = options.map((option) => ({
    ...structuredClone(option),
    optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
  }))
  if (question.kind === 'MULTIPLE_CHOICE') {
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      configuration: { options: duplicatedOptions },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.flatMap((id) => {
          const mappedId = optionIds.get(id)
          return mappedId ? [mappedId] : []
        }),
      },
    }
  }
  const correctOptionId = question.solution.correctOptionId
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    options: duplicatedOptions,
    solution: {
      correctOptionId: correctOptionId
        ? (optionIds.get(correctOptionId) ?? null)
        : null,
    },
  }
}

export function changeQuestionKind(
  question: LearningQuestion,
  kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TEXT'
): LearningQuestion {
  if (question.kind === kind) return question

  const shared = {
    questionId: question.questionId,
    prompt: question.prompt,
    explanation: question.explanation,
  }

  if (kind === 'TEXT') {
    return {
      ...shared,
      kind: 'TEXT',
      configuration: {},
      solution: { acceptedAnswers: [''] },
    }
  }

  if (kind === 'SINGLE_CHOICE') {
    return {
      ...shared,
      kind: 'SINGLE_CHOICE',
      options: [],
      solution: { correctOptionId: null },
    }
  }

  return {
    ...shared,
    kind: 'MULTIPLE_CHOICE',
    configuration: { options: [] },
    solution: { correctOptionIds: [] },
  }
}

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
