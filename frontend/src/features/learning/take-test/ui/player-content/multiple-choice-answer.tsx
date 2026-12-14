import { Checkbox } from '@/shared/ui/core/checkbox'
import { LearningFormattedLabel, type QUESTION_KIND } from '@/entities/learning'
import { optionLetter } from './player-content-helpers'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'

export function MultipleChoiceAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<
    PlayerQuestion,
    { kind: typeof QUESTION_KIND.MULTIPLE_CHOICE }
  >
}) {
  return (
    <div
      role='group'
      aria-label={`Select all that apply for question ${number}`}
      className='space-y-2'
    >
      {question.options.map((option, index) => {
        const selected = answers[question.questionId]
        const selectedOptionIds = Array.isArray(selected) ? selected : []
        return (
          <label
            key={option.optionId}
            htmlFor={`answer-${question.questionId}-${option.optionId}`}
            className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
          >
            <Checkbox
              id={`answer-${question.questionId}-${option.optionId}`}
              className='mt-1'
              checked={selectedOptionIds.includes(option.optionId)}
              disabled={disabled}
              onCheckedChange={(checked) => {
                const next = new Set(selectedOptionIds)
                if (checked === true) next.add(option.optionId)
                else next.delete(option.optionId)
                onAnswer(question.questionId, [...next])
              }}
            />
            <span className='whitespace-pre-wrap'>
              {optionLetter(index)}.{' '}
              <LearningFormattedLabel label={option.label} />
            </span>
          </label>
        )
      })}
    </div>
  )
}
