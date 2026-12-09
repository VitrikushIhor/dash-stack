import { Fragment, type ReactNode } from 'react'
import type {
  LearningLabelDocument,
  LearningLabelMark,
} from '../model/learning-content'

export function LearningFormattedLabel({
  label,
}: {
  label: LearningLabelDocument
}) {
  return (
    <>
      {label.content.map((paragraph, paragraphIndex) => (
        <Fragment key={paragraphIndex}>
          {paragraphIndex > 0 && <br />}
          {paragraph.content.map((node, nodeIndex) => (
            <Fragment key={nodeIndex}>
              {renderMarks(node.text, node.marks)}
            </Fragment>
          ))}
        </Fragment>
      ))}
    </>
  )
}

function renderMarks(
  text: string,
  marks: readonly LearningLabelMark[] | undefined
): ReactNode {
  let content: ReactNode = text
  for (const mark of marks ?? []) {
    if (mark.type === 'bold') content = <strong>{content}</strong>
    if (mark.type === 'italic') content = <em>{content}</em>
    if (mark.type === 'underline') content = <u>{content}</u>
  }
  return content
}
