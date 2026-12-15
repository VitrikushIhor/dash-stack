import { QUESTION_KIND } from '@/entities/learning'
import { GapsQuestionPrompt } from './gaps-question-prompt'
import { promptTextOf } from './player-content-helpers'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'
import { QuestionAnswerControl } from './question-answer-control'

export function PlayerQuestionFieldset({
  question,
  ...props
}: AnswerProps & { question: PlayerQuestion }) {
  return (
    <fieldset
      className='bg-card space-y-3 rounded-xl border p-5'
      disabled={props.disabled}
    >
      {question.kind === QUESTION_KIND.GAPS ? (
        <GapsQuestionPrompt
          question={question}
          questionNumber={props.number}
          answers={props.answers}
          onAnswer={props.onAnswer}
        />
      ) : (
        <legend className='float-left w-full px-0 font-semibold whitespace-pre-wrap'>
          {props.number}. {promptTextOf(question)}
        </legend>
      )}
      <div className='clear-both'>
        <QuestionAnswerControl question={question} {...props} />
      </div>
    </fieldset>
  )
}
