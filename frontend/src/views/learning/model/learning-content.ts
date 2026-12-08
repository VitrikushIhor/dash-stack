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
  kind: LearningQuestion['kind']
): LearningQuestion {
  if (question.kind === 'TEXT' && kind !== 'TEXT') {
    const options = [
      { optionId: crypto.randomUUID(), label: emptyDocument() },
      { optionId: crypto.randomUUID(), label: emptyDocument() },
    ]
    return kind === 'SINGLE_CHOICE'
      ? {
          questionId: question.questionId,
          kind,
          prompt: question.prompt,
          options,
          solution: { correctOptionId: null },
          explanation: question.explanation,
        }
      : {
          questionId: question.questionId,
          kind,
          prompt: question.prompt,
          configuration: { options },
          solution: { correctOptionIds: [] },
          explanation: question.explanation,
        }
  }
  if (question.kind !== 'TEXT' && kind === 'TEXT') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      configuration: {},
      solution: { acceptedAnswers: [''] },
      explanation: question.explanation,
    }
  }
  if (question.kind === 'SINGLE_CHOICE' && kind === 'MULTIPLE_CHOICE') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      configuration: { options: question.options },
      solution: {
        correctOptionIds: question.solution.correctOptionId
          ? [question.solution.correctOptionId]
          : [],
      },
      explanation: question.explanation,
    }
  }
  if (question.kind === 'MULTIPLE_CHOICE' && kind === 'SINGLE_CHOICE') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      options: question.configuration.options,
      solution: {
        correctOptionId:
          question.configuration.options.find((option) =>
            question.solution.correctOptionIds.includes(option.optionId)
          )?.optionId ?? null,
      },
      explanation: question.explanation,
    }
  }
  return question
}

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
