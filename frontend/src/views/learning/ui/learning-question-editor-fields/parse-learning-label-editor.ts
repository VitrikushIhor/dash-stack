import type {
  LearningDocument,
  LearningInlineMark,
  LearningTextNode,
} from '../../model/learning-content'
import {
  INLINE_MARK_ORDER,
  type InlineMarkType,
  inlineMarkForTagName,
} from '../inline-mark-tags'

const LINE_BREAK_TAG_NAME = 'BR'
const LINE_BREAK = '\n'

export function parseLearningLabelEditor(
  element: HTMLElement
): LearningDocument {
  const nodes: LearningTextNode[] = []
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
  output: LearningTextNode[]
): void {
  for (const node of children) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendTextNode(node.textContent ?? '', inheritedMarks, output)
    } else if (node instanceof Element) {
      appendElementNode(node, inheritedMarks, output)
    }
  }
}

function appendElementNode(
  element: Element,
  inheritedMarks: readonly InlineMarkType[],
  output: LearningTextNode[]
): void {
  if (element.tagName === LINE_BREAK_TAG_NAME) {
    appendTextNode(LINE_BREAK, inheritedMarks, output)
    return
  }
  const mark = inlineMarkForTagName(element.tagName)
  const marks = mark ? sortMarks([...inheritedMarks, mark]) : inheritedMarks
  appendEditableNodes(element.childNodes, marks, output)
}

function appendTextNode(
  text: string,
  marks: readonly InlineMarkType[],
  output: LearningTextNode[]
): void {
  if (text.length === 0) return
  const previous = output.at(-1)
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

function sortMarks(marks: readonly InlineMarkType[]): InlineMarkType[] {
  const uniqueMarks = new Set(marks)
  return INLINE_MARK_ORDER.filter((mark) => uniqueMarks.has(mark))
}

function sameMarks(
  previous: readonly LearningInlineMark[] | undefined,
  next: readonly InlineMarkType[]
): boolean {
  const previousTypes = previous?.map(({ type }) => type) ?? []
  return (
    previousTypes.length === next.length &&
    previousTypes.every((type, index) => type === next[index])
  )
}
