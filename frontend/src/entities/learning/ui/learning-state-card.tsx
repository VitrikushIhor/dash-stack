import { type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import {
  LEARNING_PILL_TONE,
  type LearningPillTone,
} from './learning-status-pill'

export const LEARNING_STATE_CARD_VARIANT = {
  SOLID: 'solid',
  DASHED: 'dashed',
} as const

export type LearningStateCardVariant =
  (typeof LEARNING_STATE_CARD_VARIANT)[keyof typeof LEARNING_STATE_CARD_VARIANT]

export const LEARNING_STATE_CARD_HEADING = {
  H1: 'h1',
  H2: 'h2',
} as const

export type LearningStateCardHeading =
  (typeof LEARNING_STATE_CARD_HEADING)[keyof typeof LEARNING_STATE_CARD_HEADING]

const ICON_TONE_CLASS_NAMES: Record<LearningPillTone, string> = {
  success: 'bg-success/10 text-emerald-700 dark:text-emerald-400',
  warning: 'bg-warning/20 text-amber-800 dark:text-amber-300',
  destructive: 'bg-destructive/10 text-destructive',
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
}

export function LearningStateCard({
  icon: Icon,
  tone = LEARNING_PILL_TONE.PRIMARY,
  title,
  description,
  actions,
  variant = LEARNING_STATE_CARD_VARIANT.SOLID,
  heading = LEARNING_STATE_CARD_HEADING.H2,
  descriptionIsAlert = false,
}: {
  icon: LucideIcon
  tone?: LearningPillTone
  title: string
  description?: string
  actions?: ReactNode
  variant?: LearningStateCardVariant
  heading?: LearningStateCardHeading
  descriptionIsAlert?: boolean
}) {
  const Heading = heading
  return (
    <div
      className={cn(
        'bg-card flex flex-col items-center gap-4 rounded-xl border p-8 text-center',
        variant === LEARNING_STATE_CARD_VARIANT.DASHED && 'border-dashed'
      )}
    >
      <span
        className={cn(
          'flex size-12 items-center justify-center rounded-full',
          ICON_TONE_CLASS_NAMES[tone]
        )}
      >
        <Icon className='size-6' aria-hidden='true' />
      </span>
      <div className='space-y-1.5'>
        <Heading className='text-lg font-semibold'>{title}</Heading>
        {description && (
          <p
            role={descriptionIsAlert ? 'alert' : undefined}
            className='text-muted-foreground max-w-md text-sm'
          >
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className='flex flex-wrap justify-center gap-2'>{actions}</div>
      )}
    </div>
  )
}
