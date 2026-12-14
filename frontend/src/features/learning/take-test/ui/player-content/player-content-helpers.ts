import {
  MATCHING_DEFAULT_PROMPT,
  type LearningPlayerContent as PlayerContentModel,
  QUESTION_KIND,
  textFromDocument,
} from '@/entities/learning'
import { type PlayerQuestion } from './player-content-types'

const FIRST_OPTION_LETTER_CODE_POINT = 0x41

export function optionLetter(index: number): string {
  return String.fromCodePoint(FIRST_OPTION_LETTER_CODE_POINT + index)
}

export function questionNumberOf(
  content: PlayerContentModel,
  groupIndex: number,
  questionIndex: number
): number {
  const previousQuestions = content.groups
    .slice(0, groupIndex)
    .reduce((total, previous) => total + previous.questions.length, 0)
  return previousQuestions + questionIndex + 1
}

export function promptTextOf(question: PlayerQuestion): string {
  const text = textFromDocument(question.prompt)
  return question.kind === QUESTION_KIND.MATCHING && !text
    ? MATCHING_DEFAULT_PROMPT
    : text
}
