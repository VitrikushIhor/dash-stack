import { type ComponentProps, type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import { cn } from '@/shared/lib/utils'

const TONES = {
  neutral: { box: 'bg-muted', icon: 'text-muted-foreground' },
  warning: { box: 'bg-warning/20', icon: 'text-warning-foreground' },
  destructive: { box: 'bg-destructive/10', icon: 'text-destructive' },
} as const

type NoticeProps = Omit<ComponentProps<'div'>, 'title'> & {
  tone: keyof typeof TONES
  icon: LucideIcon
  title: string
  /** Buttons or links under the text */
  action?: ReactNode
}

/** A message inside a page or a dialog. Give it a role when it appears after an action. */
export function Notice({
  tone,
  icon: Icon,
  title,
  action,
  className,
  children,
  ...props
}: NoticeProps) {
  const { box, icon } = TONES[tone]

  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg px-4 py-3.5 text-sm',
        box,
        className
      )}
      {...props}
    >
      <Icon
        aria-hidden='true'
        className={cn('mt-px size-4.5 shrink-0', icon)}
      />
      <div className='min-w-0 flex-1 space-y-1 wrap-anywhere'>
        {/* Not in the colour of the tone: on this tint its contrast is below 4.5. */}
        <p className='font-semibold'>{title}</p>
        <div>{children}</div>
        {action && <div className='flex flex-wrap gap-2 pt-1.5'>{action}</div>}
      </div>
    </div>
  )
}
