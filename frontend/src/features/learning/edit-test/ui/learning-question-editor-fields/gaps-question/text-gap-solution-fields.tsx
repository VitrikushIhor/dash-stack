'use client'

import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { MAX_TEXT_ANSWER_ALTERNATIVES } from '@/entities/learning'

export function TextGapSolutionFields({
  gapNumber,
  answers,
  onChange,
}: {
  gapNumber: number
  answers: string[]
  onChange: (answers: string[]) => void
}) {
  return (
    <div className='space-y-2'>
      <p className='text-muted-foreground text-sm'>Accepted answers</p>
      {answers.map((answer, index) => (
        <div key={`${gapNumber}-${index}`} className='flex gap-2'>
          <Input
            aria-label={`Accepted answer ${index + 1} for gap ${gapNumber}`}
            value={answer}
            onChange={(event) =>
              onChange(
                answers.map((candidate, candidateIndex) =>
                  candidateIndex === index ? event.target.value : candidate
                )
              )
            }
          />
          <Button
            type='button'
            variant='outline'
            aria-label={`Remove accepted answer ${index + 1} from gap ${gapNumber}`}
            onClick={() =>
              onChange(answers.filter((_, itemIndex) => itemIndex !== index))
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type='button'
        variant='outline'
        disabled={answers.length >= MAX_TEXT_ANSWER_ALTERNATIVES}
        onClick={() => onChange([...answers, ''])}
      >
        Add accepted answer
      </Button>
    </div>
  )
}
