import {
  type LearningAnswerValue,
  type LearningPlayerContent as PlayerContentModel,
  type QUESTION_KIND,
} from '@/entities/learning'

export type PlayerQuestion =
  PlayerContentModel['groups'][number]['questions'][number]

export type AnswerProps = {
  number: number
  answers: Readonly<Record<string, LearningAnswerValue>>
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
  disabled: boolean
}

export type PlayerGapsQuestion = Extract<
  PlayerQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>

export type PlayerGap = PlayerGapsQuestion['configuration']['gaps'][number]

export type GapPromptBlock = PlayerGapsQuestion['prompt']['content'][number]
