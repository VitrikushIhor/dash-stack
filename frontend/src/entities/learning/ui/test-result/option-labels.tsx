import { Fragment } from 'react'
import { type LearningDocument } from '../../model/learning-content.schema'
import { LearningFormattedLabel } from '../learning-formatted-label'
import { LABEL_SEPARATOR } from './test-result-text'

export function OptionLabels({
  options,
  optionIds,
  fallback,
}: {
  options: readonly { optionId: string; label: LearningDocument }[]
  optionIds: readonly (string | null)[]
  fallback: string
}) {
  const selected = options.filter((option) =>
    optionIds.includes(option.optionId)
  )
  if (selected.length === 0) return fallback
  return selected.map((option, index) => (
    <Fragment key={option.optionId}>
      {index > 0 && LABEL_SEPARATOR}
      <LearningFormattedLabel label={option.label} />
    </Fragment>
  ))
}
