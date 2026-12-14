import { type LearningResult } from '../../model/learning-content'
import { type QUESTION_KIND } from '../../model/learning-question-constants'

export type ResultQuestion =
  LearningResult['content']['groups'][number]['questions'][number]

export type QuestionResult = LearningResult['questions'][number]

export type GapsResultQuestion = Extract<
  ResultQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>

export type GapsQuestionResult = Extract<
  QuestionResult,
  { kind: typeof QUESTION_KIND.GAPS }
>
