import {
  MATCHING_DEFAULT_PROMPT,
  type LearningPlayerContent as PlayerContentModel,
  QUESTION_KIND,
  textFromDocument,
} from '@/entities/learning'
import { type PlayerQuestion } from './player-content-types'

const FIRST_OPTION_LETTER_CODE_POINT = 0x41
const SHORT_OPTION_MAX_LENGTH = 40

export const ANSWER_OPTION_CARD_CLASS_NAME =
  'hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10 flex cursor-pointer items-start gap-3 rounded-md border-2 px-4 py-3'

export function hasOnlyShortOptions(
  options: readonly { label: Parameters<typeof textFromDocument>[0] }[]
): boolean {
  return options.every(
    ({ label }) => textFromDocument(label).length <= SHORT_OPTION_MAX_LENGTH
  )
}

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
