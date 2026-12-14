import { renderGapPrompt, textFromDocument } from '../../model/learning-content'
import {
  MATCHING_DEFAULT_PROMPT,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { type ResultQuestion } from './test-result-types'

export const LABEL_SEPARATOR = ' · '

export function resultPromptText(question: ResultQuestion): string {
  if (question.kind === QUESTION_KIND.GAPS)
    return renderGapPrompt(question.prompt)
  const text = textFromDocument(question.prompt)
  return question.kind === QUESTION_KIND.MATCHING && !text
    ? MATCHING_DEFAULT_PROMPT
    : text
}

export function typedAnswerText(text: string | null): string {
  return text?.trim() ? text : 'No answer'
}
