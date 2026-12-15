import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import type { CopySource } from '../../model/copy-source-types'

export function PendingCopyNotice({
  pendingCopy,
  isCopying,
  disabled,
  onRetry,
}: {
  readonly pendingCopy: CopySource | null
  readonly isCopying: boolean
  readonly disabled: boolean
  readonly onRetry: () => void
}) {
  if (!pendingCopy) return null
  if (isCopying) {
    return (
      <output className='bg-primary/10 text-primary flex items-center gap-2 rounded-md px-3 py-2 text-sm'>
        <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        Copying exercise…
      </output>
    )
  }
  return (
    <div className='bg-primary/10 flex items-center justify-between gap-3 rounded-md p-3'>
      <output className='text-muted-foreground text-sm'>
        The previous copy did not receive a response. Retry the same operation
        to safely check its result.
      </output>
      <Button
        type='button'
        variant='outline'
        disabled={disabled}
        onClick={onRetry}
      >
        Retry pending copy
      </Button>
    </div>
  )
}
