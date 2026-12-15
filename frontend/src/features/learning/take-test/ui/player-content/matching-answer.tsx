import { ArrowRight } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  LearningFormattedLabel,
  type QUESTION_KIND,
  createPlaceholderValue,
  readAnswerMap,
} from '@/entities/learning'
import { type AnswerProps, type PlayerQuestion } from './player-content-types'

const UNANSWERED_MATCH_VALUE = '__unanswered__'

export function MatchingAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<PlayerQuestion, { kind: typeof QUESTION_KIND.MATCHING }>
}) {
  const { left, right } = question.configuration
  const selectedRightIds = readAnswerMap(answers, question.questionId)
  const unansweredValue = createPlaceholderValue(
    right.map(({ elementId }) => elementId),
    UNANSWERED_MATCH_VALUE
  )
  const select = (leftId: string, rightId: string) => {
    const { [leftId]: _previous, ...others } = selectedRightIds
    onAnswer(
      question.questionId,
      rightId === unansweredValue ? others : { ...others, [leftId]: rightId }
    )
  }
  return (
    <div className='space-y-2'>
      {left.map((leftElement, index) => {
        const takenElsewhere = new Set(
          Object.entries(selectedRightIds)
            .filter(([leftId]) => leftId !== leftElement.elementId)
            .map(([, rightId]) => rightId)
        )
        return (
          <div
            key={leftElement.elementId}
            className='grid gap-2 rounded-md border px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3'
          >
            <p className='font-normal'>
              {index + 1}. <LearningFormattedLabel label={leftElement.label} />
            </p>
            <ArrowRight
              className='text-muted-foreground hidden size-4 sm:block'
              aria-hidden='true'
            />
            <Select
              value={selectedRightIds[leftElement.elementId] ?? unansweredValue}
              onValueChange={(rightId) =>
                select(leftElement.elementId, rightId)
              }
            >
              <SelectTrigger
                aria-label={`Match for left item ${index + 1} in question ${number}`}
                disabled={disabled}
              >
                <SelectValue placeholder='Choose a match' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={unansweredValue}>Unanswered</SelectItem>
                {right.map((rightElement) => (
                  <SelectItem
                    key={rightElement.elementId}
                    value={rightElement.elementId}
                    disabled={takenElsewhere.has(rightElement.elementId)}
                  >
                    <LearningFormattedLabel label={rightElement.label} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      })}
    </div>
  )
}
