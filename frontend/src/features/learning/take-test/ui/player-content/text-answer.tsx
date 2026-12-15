import { Textarea } from '@/shared/ui/core/textarea'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  type QUESTION_KIND,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  readAnswerValue,
} from '@/entities/learning'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'

export function TextAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<PlayerQuestion, { kind: typeof QUESTION_KIND.TEXT }>
}) {
  const textAnswer = readAnswerValue(answers, question.questionId)
  return (
    <div className='max-w-[420px] space-y-1'>
      <Textarea
        aria-label={`Text answer for question ${number}`}
        disabled={disabled}
        value={textAnswer}
        rows={2}
        onChange={(event) => onAnswer(question.questionId, event.target.value)}
        placeholder='Type your answer'
      />
      <TextAnswerFeedback text={textAnswer} />
    </div>
  )
}

export function TextAnswerFeedback({ text }: { readonly text: string }) {
  const length = countTextAnswerGraphemes(text)
  const tooLong = length > MAX_TEXT_ANSWER_GRAPHEMES
  return (
    <>
      <span
        className={`block text-right text-xs ${tooLong ? 'text-destructive' : 'text-muted-foreground'}`}
        role={tooLong ? 'alert' : undefined}
      >
        {length}/{MAX_TEXT_ANSWER_GRAPHEMES}
        {tooLong && ' · Maximum length exceeded'}
      </span>
      {!isPersistableTextAnswer(text) && (
        <span role='alert' className='text-destructive block text-xs'>
          Remove unsupported NUL or invalid Unicode characters.
        </span>
      )}
    </>
  )
}
