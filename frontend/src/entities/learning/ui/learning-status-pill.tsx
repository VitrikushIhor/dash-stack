import { type ReactNode } from 'react'
import { LearningPill } from './learning-pill'

export const LEARNING_PILL_TONE = {
  SUCCESS: 'success',
  WARNING: 'warning',
  DESTRUCTIVE: 'destructive',
  NEUTRAL: 'neutral',
  PRIMARY: 'primary',
} as const

export type LearningPillTone =
  (typeof LEARNING_PILL_TONE)[keyof typeof LEARNING_PILL_TONE]

const TONE_CLASS_NAMES: Record<LearningPillTone, string> = {
  success: 'bg-success/10 text-emerald-700 dark:text-emerald-400',
  warning: 'bg-warning/20 text-amber-800 dark:text-amber-300',
  destructive: 'bg-destructive/10 text-destructive',
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
}

export function LearningStatusPill({
  tone,
  children,
}: {
  tone: LearningPillTone
  children: ReactNode
}) {
  return (
    <LearningPill className={TONE_CLASS_NAMES[tone]}>{children}</LearningPill>
  )
}
