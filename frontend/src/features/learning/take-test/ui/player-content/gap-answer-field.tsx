import { Input } from '@/shared/ui/core/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { GAP_MODE, LearningFormattedLabel } from '@/entities/learning'
import { type PlayerGap } from './player-content-types'
import { TextAnswerFeedback } from './text-answer'

export function GapAnswerField({
  gap,
  gapNumber,
  questionNumber,
  value,
  onChange,
}: {
  gap: PlayerGap
  gapNumber: number
  questionNumber: number
  value: string
  onChange: (value: string) => void
}) {
  const label = `Answer for gap ${gapNumber} in question ${questionNumber}`
  if (gap.mode === GAP_MODE.TEXT) {
    return (
      <span className='mx-1 inline-flex w-36 flex-col align-middle'>
        <Input
          aria-label={label}
          className='h-9'
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <TextAnswerFeedback text={value} />
      </span>
    )
  }
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className='mx-1 inline-flex h-9 w-auto min-w-32 align-middle'
      >
        <SelectValue placeholder='Choose…' />
      </SelectTrigger>
      <SelectContent>
        {gap.options.map((option) => (
          <SelectItem key={option.optionId} value={option.optionId}>
            <LearningFormattedLabel label={option.label} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
