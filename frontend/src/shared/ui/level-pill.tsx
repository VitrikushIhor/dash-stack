import { cn } from '@/shared/lib/utils'
import { Pill } from './pill'

const LEVEL_CLASS_NAMES = {
  A1: 'bg-success/10 text-success-foreground',
  A2: 'bg-success/10 text-success-foreground',
  B1: 'bg-primary/10 text-primary',
  B2: 'bg-primary/10 text-primary',
  C1: 'bg-chart-4/15 text-purple-700 dark:text-purple-300',
  C2: 'bg-chart-4/15 text-purple-700 dark:text-purple-300',
} as const

export function LevelPill({
  level,
  className,
}: {
  level: keyof typeof LEVEL_CLASS_NAMES
  className?: string
}) {
  return (
    <Pill className={cn(LEVEL_CLASS_NAMES[level], className)}>{level}</Pill>
  )
}
