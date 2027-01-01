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
}: {
  level: keyof typeof LEVEL_CLASS_NAMES
}) {
  return <Pill className={LEVEL_CLASS_NAMES[level]}>{level}</Pill>
}
