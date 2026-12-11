import { Fragment, type ReactNode } from 'react'
import type {
  LearningDocument,
  LearningInlineMark,
} from '../model/learning-content'
import { INLINE_MARK_TAG } from './inline-mark-tags'

export function LearningFormattedLabel({ label }: { label: LearningDocument }) {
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
  marks: readonly LearningInlineMark[] | undefined
): ReactNode {
  let content: ReactNode = text
  for (const mark of marks ?? []) {
    const Tag = INLINE_MARK_TAG[mark.type]
    content = <Tag>{content}</Tag>
  }
  return content
}
