'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  LEARNING_TEST_VISIBILITY,
  LEARNING_TEST_VISIBILITY_LABEL,
  type LearningTestVisibility,
} from '../model/learning-test-visibility'

const VISIBILITY_OPTIONS = Object.values(LEARNING_TEST_VISIBILITY)
const VISIBILITY_VALUES: ReadonlySet<string> = new Set(VISIBILITY_OPTIONS)

function isLearningVisibility(value: string): value is LearningTestVisibility {
  return VISIBILITY_VALUES.has(value)
}

function changeButtonLabel(
  isChangingVisibility: boolean,
  hasPendingVisibility: boolean
): string {
  if (isChangingVisibility) return 'Changing…'
  if (hasPendingVisibility) return 'Retry visibility change'
  return 'Change visibility'
}

export function LearningVisibilityControl({
  visibility,
  onVisibilityChange,
  selectDisabled,
  canChangeVisibility,
  isChangingVisibility,
  hasPendingVisibility,
  onChangeVisibility,
}: {
  visibility: LearningTestVisibility | ''
  onVisibilityChange: (visibility: LearningTestVisibility) => void
  selectDisabled: boolean
  canChangeVisibility: boolean
  isChangingVisibility: boolean
  hasPendingVisibility: boolean
  onChangeVisibility: () => void
}) {
  return (
    <>
      <Select
        disabled={selectDisabled}
        value={visibility}
        onValueChange={(value) => {
          if (isLearningVisibility(value)) onVisibilityChange(value)
        }}
      >
        <SelectTrigger aria-label='Set visibility'>
          <SelectValue placeholder='Set visibility' />
        </SelectTrigger>
        <SelectContent>
          {VISIBILITY_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {LEARNING_TEST_VISIBILITY_LABEL[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type='button'
        variant='outline'
        disabled={!canChangeVisibility}
        onClick={onChangeVisibility}
        aria-busy={isChangingVisibility}
      >
        {isChangingVisibility && (
          <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        )}
        {changeButtonLabel(isChangingVisibility, hasPendingVisibility)}
      </Button>
    </>
  )
}
