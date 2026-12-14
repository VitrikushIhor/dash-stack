'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Search } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { Dialog, DialogTrigger } from '@/shared/ui/core/dialog'
import type { CopySource } from '../model/copy-source-types'

const CopySourcePickerContent = dynamic(() =>
  import('./copy-source/copy-source-picker-content').then(
    (mod) => mod.CopySourcePickerContent
  )
)

// The picker body (filters, results, queries) loads on the first open and
// stays mounted so filters survive reopening.
export function LearningTestCopySourcePicker({
  actorId,
  disabled,
  pendingCopy,
  exerciseCount,
  isCopying,
  onCopy,
}: {
  readonly actorId: string
  readonly disabled: boolean
  readonly pendingCopy: CopySource | null
  readonly exerciseCount: number
  readonly isCopying: boolean
  readonly onCopy: (source?: CopySource) => void
}) {
  const [open, setOpen] = useState(false)
  const [hasOpened, setHasOpened] = useState(false)
  const previousExerciseCount = useRef(exerciseCount)

  useEffect(() => {
    if (exerciseCount > previousExerciseCount.current) setOpen(false)
    previousExerciseCount.current = exerciseCount
  }, [exerciseCount])

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (next) setHasOpened(true)
  }

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger asChild>
          <Button type='button' variant='outline' disabled={disabled}>
            <Search className='size-4' aria-hidden='true' />
            Add exercise
          </Button>
        </DialogTrigger>
        {hasOpened && (
          <CopySourcePickerContent
            actorId={actorId}
            open={open}
            disabled={disabled}
            pendingCopy={pendingCopy}
            isCopying={isCopying}
            onCopy={onCopy}
          />
        )}
      </Dialog>
    </div>
  )
}
