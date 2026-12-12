import { Fragment, type ReactNode } from 'react'
import {
  type LearningInlineMark,
  type LearningTextNode,
} from '../model/learning-content'
import { type LearningDocument } from '../model/learning-content.schema'
import { INLINE_MARK_TAG } from './inline-mark-tags'

type LabelSegment = {
  key: string
  startsLine: boolean
  node: LearningTextNode
}

// Keys come from each segment's text offset, which is stable for static labels.
function labelSegments(label: LearningDocument): LabelSegment[] {
  const segments: LabelSegment[] = []
  let offset = 0
  label.content.forEach((paragraph, paragraphIndex) => {
    paragraph.content.forEach((node, nodeIndex) => {
      segments.push({
        key: `${offset}`,
        startsLine: paragraphIndex > 0 && nodeIndex === 0,
        node,
      })
      offset += node.text.length + 1
    })
  })
  return segments
}

export function LearningFormattedLabel({ label }: { label: LearningDocument }) {
  return (
    <>
      {labelSegments(label).map(({ key, startsLine, node }) => (
        <Fragment key={key}>
          {startsLine && <br />}
          {renderMarks(node.text, node.marks)}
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
