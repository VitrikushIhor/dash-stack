import { cn } from '@/shared/lib/utils'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import { LearningFormattedLabel, type QUESTION_KIND } from '@/entities/learning'
import {
  ANSWER_OPTION_CARD_CLASS_NAME,
  hasOnlyShortOptions,
  optionLetter,
} from './player-content-helpers'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'

export function SingleChoiceAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<
    PlayerQuestion,
    { kind: typeof QUESTION_KIND.SINGLE_CHOICE }
  >
}) {
  const selectedAnswer = answers[question.questionId]
  return (
    <RadioGroup
      aria-label={`Answer for question ${number}`}
      value={typeof selectedAnswer === 'string' ? selectedAnswer : ''}
      className={cn(
        'grid gap-2',
        hasOnlyShortOptions(question.options) && 'md:grid-cols-2'
      )}
      disabled={disabled}
      onValueChange={(optionId) => onAnswer(question.questionId, optionId)}
    >
      {question.options.map((option, index) => (
        <label
          key={option.optionId}
          htmlFor={`answer-${question.questionId}-${option.optionId}`}
          className={ANSWER_OPTION_CARD_CLASS_NAME}
        >
          <RadioGroupItem
            id={`answer-${question.questionId}-${option.optionId}`}
            className='mt-1'
            value={option.optionId}
          />
          <span className='whitespace-pre-wrap'>
            {optionLetter(index)}.{' '}
            <LearningFormattedLabel label={option.label} />
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}
