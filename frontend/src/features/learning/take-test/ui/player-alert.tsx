import { type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'

export function PlayerAlert({
  icon: Icon,
  children,
  actionLabel,
  onAction,
}: {
  icon: LucideIcon
  children: ReactNode
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div
      role='alert'
      className='border-destructive/40 bg-destructive/5 flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm'
    >
      <Icon className='text-destructive size-5 shrink-0' aria-hidden='true' />
      <p className='text-muted-foreground min-w-0 flex-1'>{children}</p>
      {actionLabel && (
        <Button type='button' variant='outline' size='sm' onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
