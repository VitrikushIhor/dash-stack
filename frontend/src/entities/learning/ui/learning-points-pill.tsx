import {
  LEARNING_PILL_TONE,
  type LearningPillTone,
  LearningStatusPill,
} from './learning-status-pill'

function getPointsTone(earned: number, max: number): LearningPillTone {
  if (earned <= 0) return LEARNING_PILL_TONE.DESTRUCTIVE
  if (earned >= max) return LEARNING_PILL_TONE.SUCCESS

  return LEARNING_PILL_TONE.WARNING
}

export function LearningPointsPill({
  earned,
  max,
}: {
  earned: number
  max: number
}) {
  return (
    <LearningStatusPill tone={getPointsTone(earned, max)}>
      {earned} / {max} points
    </LearningStatusPill>
  )
}
