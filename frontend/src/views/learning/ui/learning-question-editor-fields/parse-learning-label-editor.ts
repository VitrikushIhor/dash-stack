import type {
  LearningLabelDocument,
  LearningLabelMark,
} from '../../model/learning-content'

type InlineMarkType = LearningLabelMark['type']
type LearningLabelTextNode =
  LearningLabelDocument['content'][number]['content'][number]

const markOrder: readonly InlineMarkType[] = ['bold', 'italic', 'underline']

export function parseLearningLabelEditor(
  element: HTMLElement
): LearningLabelDocument {
  const nodes: LearningLabelTextNode[] = []
  appendEditableNodes(element.childNodes, [], nodes)

  return {
    schemaVersion: 1,
    type: 'doc',
    content: nodes.length === 0 ? [] : [{ type: 'paragraph', content: nodes }],
  }
}

function appendEditableNodes(
  children: Iterable<Node>,
  inheritedMarks: readonly InlineMarkType[],
  output: LearningLabelTextNode[]
): void {
  for (const node of children) {
    if (node.nodeType === 3) {
      appendTextNode(node.textContent ?? '', inheritedMarks, output)
      continue
    }
    if (node.nodeType !== 1) continue

    const elementNode = node as Element
    if (elementNode.tagName === 'BR') {
      appendTextNode('\n', inheritedMarks, output)
      continue
    }

    const mark = markForTag(elementNode.tagName)
    const marks = mark ? sortMarks([...inheritedMarks, mark]) : inheritedMarks
    appendEditableNodes(elementNode.childNodes, marks, output)
  }
}

function appendTextNode(
  text: string,
  marks: readonly InlineMarkType[],
  output: LearningLabelTextNode[]
): void {
  if (text.length === 0) return
  const previous = output[output.length - 1]
  if (previous && sameMarks(previous.marks, marks)) {
    output[output.length - 1] = { ...previous, text: previous.text + text }
    return
  }
  output.push({
    type: 'text',
    text,
    ...(marks.length === 0 ? {} : { marks: marks.map((type) => ({ type })) }),
  })
}

function markForTag(tagName: string): InlineMarkType | null {
  if (tagName === 'B' || tagName === 'STRONG') return 'bold'
  if (tagName === 'I' || tagName === 'EM') return 'italic'
  if (tagName === 'U') return 'underline'
  return null
}

function sortMarks(marks: readonly InlineMarkType[]): InlineMarkType[] {
  const uniqueMarks = new Set(marks)
  return markOrder.filter((mark) => uniqueMarks.has(mark))
}

function sameMarks(
  previous: readonly LearningLabelMark[] | undefined,
  next: readonly InlineMarkType[]
): boolean {
  const previousTypes = previous?.map(({ type }) => type) ?? []
  return (
    previousTypes.length === next.length &&
    previousTypes.every((type, index) => type === next[index])
  )
}
