import type { LearningAnswer } from '../api/learning-types'
import type { LearningPlayerContent } from './learning-content'
import {
  readMatchingAnswerValues,
  toMatchingAnswerPairs,
} from './learning-matching-answer'
import {
  type LearningAnswerValue,
  MAX_TEXT_ANSWER_GRAPHEMES,
  canCountTextAnswerGraphemes,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  readGapAnswerValues,
  readTextAnswer,
} from './learning-text-answer'

type TextAnswerInput = { label: string; value: string }

export function getSubmissionTextAnswerError(
  content: LearningPlayerContent,
  answers: Readonly<Record<string, LearningAnswerValue>>
): string | null {
  const invalidAnswer = collectTextAnswers(content, answers).find(
    ({ value }) =>
      !isPersistableTextAnswer(value) ||
      !canCountTextAnswerGraphemes() ||
      countTextAnswerGraphemes(value) > MAX_TEXT_ANSWER_GRAPHEMES
  )
  if (!invalidAnswer) return null
  return getInvalidTextAnswerMessage(invalidAnswer)
}

function collectTextAnswers(
  content: LearningPlayerContent,
  answers: Readonly<Record<string, LearningAnswerValue>>
): TextAnswerInput[] {
  let questionNumber = 0
  return content.groups.flatMap((group) =>
    group.questions.flatMap((question) => {
      questionNumber += 1
      if (question.kind === 'TEXT') {
        return [
          {
            label: 'Text answers',
            value: readTextAnswer(answers, question.questionId),
          },
        ]
      }
      if (question.kind !== 'GAPS') return []
      const gapAnswers = readGapAnswerValues(answers, question.questionId)
      return question.configuration.gaps.flatMap((gap, gapIndex) =>
        gap.mode === 'TEXT'
          ? [
              {
                label: `Answer for gap ${gapIndex + 1} in question ${questionNumber}`,
                value: gapAnswers[gap.gapId] ?? '',
              },
            ]
          : []
      )
    })
  )
}

function getInvalidTextAnswerMessage({
  label,
  value,
}: TextAnswerInput): string {
  if (!isPersistableTextAnswer(value)) {
    return label === 'Text answers'
      ? 'A text answer contains unsupported characters. Remove NUL or invalid Unicode characters before submitting.'
      : `${label} contains unsupported characters. Remove NUL or invalid Unicode characters before submitting.`
  }
  if (!canCountTextAnswerGraphemes()) {
    return `This browser cannot validate ${label.toLowerCase()} length. Update your browser to submit this answer.`
  }
  return `${label} must be ${MAX_TEXT_ANSWER_GRAPHEMES} characters or fewer.`
}

export function createLearningAnswerSnapshot(
  content: LearningPlayerContent,
  answers: Readonly<Record<string, LearningAnswerValue>>
): LearningAnswer[] {
  return content.groups.flatMap((group) =>
    group.questions.map((question): LearningAnswer => {
      const answer = answers[question.questionId]
      switch (question.kind) {
        case 'SINGLE_CHOICE':
          return {
            questionId: question.questionId,
            kind: question.kind,
            selectedOptionId: typeof answer === 'string' ? answer : null,
          }
        case 'MULTIPLE_CHOICE':
          return {
            questionId: question.questionId,
            kind: question.kind,
            selectedOptionIds: Array.isArray(answer) ? [...answer] : [],
          }
        case 'TEXT':
          return {
            questionId: question.questionId,
            kind: question.kind,
            text: readTextAnswer(answers, question.questionId),
          }
        case 'GAPS': {
          const gapAnswers = readGapAnswerValues(answers, question.questionId)
          return {
            questionId: question.questionId,
            kind: question.kind,
            gaps: question.configuration.gaps.map((gap) =>
              gap.mode === 'TEXT'
                ? {
                    gapId: gap.gapId,
                    mode: gap.mode,
                    text: gapAnswers[gap.gapId] ?? '',
                  }
                : {
                    gapId: gap.gapId,
                    mode: gap.mode,
                    selectedOptionId: gapAnswers[gap.gapId] ?? null,
                  }
            ),
          }
        }
        case 'MATCHING':
          return {
            questionId: question.questionId,
            kind: question.kind,
            pairs: toMatchingAnswerPairs(
              question.configuration.left.map(({ elementId }) => elementId),
              readMatchingAnswerValues(answers, question.questionId)
            ),
          }
      }
    })
  )
}
