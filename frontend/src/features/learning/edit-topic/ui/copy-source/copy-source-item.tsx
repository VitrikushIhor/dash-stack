import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import type { CopySource } from '../../model/copy-source-types'

function sourceSummary(source: CopySource): string {
  const owner = source.isOwnedByActor ? 'Your test' : 'Public test'
  const snapshot =
    source.snapshot === 'DRAFT' ? 'Current draft' : 'Published version'
  const level = source.englishLevel ?? 'No level'
  return `${owner} · ${snapshot} · ${level}`
}

export function CopySourceItem({
  source,
  copyDisabled,
  showSpinner,
  onCopy,
}: {
  readonly source: CopySource
  readonly copyDisabled: boolean
  readonly showSpinner: boolean
  readonly onCopy: (source: CopySource) => void
}) {
  return (
    <li className='flex flex-wrap items-center justify-between gap-3 p-3'>
      <div className='min-w-0 flex-1'>
        <p className='truncate font-medium'>{source.title}</p>
        <p className='text-muted-foreground mt-1 line-clamp-2 text-sm'>
          {source.description || 'No description'}
        </p>
        <p className='text-muted-foreground mt-1 text-xs'>
          {sourceSummary(source)}
        </p>
      </div>
      <Button
        type='button'
        variant='outline'
        disabled={copyDisabled}
        onClick={() => onCopy(source)}
      >
        {showSpinner && (
          <Loader2 className='size-4 animate-spin' aria-hidden='true' />
        )}
        Copy to topic
      </Button>
    </li>
  )
}
