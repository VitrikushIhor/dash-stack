import { QUESTION_KIND } from '@/entities/learning'
import { MatchingAnswer } from './matching-answer'
import { MultipleChoiceAnswer } from './multiple-choice-answer'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'
import { SingleChoiceAnswer } from './single-choice-answer'
import { TextAnswer } from './text-answer'

export function QuestionAnswerControl({
  question,
  ...props
}: AnswerProps & { question: PlayerQuestion }) {
  switch (question.kind) {
    case QUESTION_KIND.SINGLE_CHOICE:
      return <SingleChoiceAnswer question={question} {...props} />
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return <MultipleChoiceAnswer question={question} {...props} />
    case QUESTION_KIND.TEXT:
      return <TextAnswer question={question} {...props} />
    case QUESTION_KIND.MATCHING:
      return <MatchingAnswer question={question} {...props} />
    case QUESTION_KIND.GAPS:
      return null
  }
}
