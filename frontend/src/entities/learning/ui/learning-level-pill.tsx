import { LevelPill } from '@/shared/ui/level-pill'
import { Pill } from '@/shared/ui/pill'
import {
  LEARNING_ENGLISH_LEVELS,
  type LearningEnglishLevel,
} from '../model/learning-english-level'

export function LearningLevelPill({
  level,
}: {
  level: LearningEnglishLevel | null
}) {
  if (level) return <LevelPill level={level} />

  return <Pill className='bg-muted text-muted-foreground'>No level</Pill>
}

export function toLearningEnglishLevel(
  value: string | null
): LearningEnglishLevel | null {
  return LEARNING_ENGLISH_LEVELS.find((level) => level === value) ?? null
}
