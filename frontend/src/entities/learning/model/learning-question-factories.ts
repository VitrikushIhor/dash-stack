import {
  type LearningDraft,
  type LearningGroup,
  type LearningQuestion,
} from './learning-content.schema'
import { createEmptyOptions, emptyDocument } from './learning-document-text'
import { QUESTION_KIND } from './learning-question-constants'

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

export function createEmptyTextQuestion(): Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.TEXT }
> {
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
    configuration: { options: createEmptyOptions() },
    solution: { correctOptionIds: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyGapsQuestion(): Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.GAPS,
    prompt: emptyDocument(),
    configuration: { gaps: [] },
    solution: { gaps: [] },
    explanation: emptyDocument(),
  }
}

export type MatchingQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MATCHING }
>

export function createEmptyMatchingElement() {
  return { elementId: crypto.randomUUID(), label: emptyDocument() }
}

export function createEmptyMatchingConfiguration(): MatchingQuestion['configuration'] {
  return {
    left: [createEmptyMatchingElement(), createEmptyMatchingElement()],
    right: [createEmptyMatchingElement(), createEmptyMatchingElement()],
  }
}

export function createEmptyMatchingQuestion(): MatchingQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.MATCHING,
    prompt: emptyDocument(),
    configuration: createEmptyMatchingConfiguration(),
    solution: { pairs: [] },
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
