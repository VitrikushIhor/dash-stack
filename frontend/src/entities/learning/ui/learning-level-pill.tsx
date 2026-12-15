import {
  LEARNING_ENGLISH_LEVELS,
  type LearningEnglishLevel,
} from '../model/learning-english-level'
import { LearningPill } from './learning-pill'

const NO_LEVEL_LABEL = 'No level'
const NO_LEVEL_CLASS_NAME = 'bg-muted text-muted-foreground'

const LEVEL_CLASS_NAMES: Record<LearningEnglishLevel, string> = {
  A1: 'bg-success/10 text-emerald-700 dark:text-emerald-400',
  A2: 'bg-success/10 text-emerald-700 dark:text-emerald-400',
  B1: 'bg-primary/10 text-primary',
  B2: 'bg-primary/10 text-primary',
  C1: 'bg-chart-4/15 text-purple-700 dark:text-purple-300',
  C2: 'bg-chart-4/15 text-purple-700 dark:text-purple-300',
}

export function LearningLevelPill({
  level,
}: {
  level: LearningEnglishLevel | null
}) {
  return (
    <LearningPill
      className={level ? LEVEL_CLASS_NAMES[level] : NO_LEVEL_CLASS_NAME}
    >
      {level ?? NO_LEVEL_LABEL}
    </LearningPill>
  )
}

export function toLearningEnglishLevel(
  value: string | null
): LearningEnglishLevel | null {
  return LEARNING_ENGLISH_LEVELS.find((level) => level === value) ?? null
}
