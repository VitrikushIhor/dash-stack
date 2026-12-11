import type { LearningMaterialInlineNode } from './learning-topic-content.schema'

type TextNode = Extract<LearningMaterialInlineNode, { type: 'text' }>
type Mark = NonNullable<TextNode['marks']>[number]
type ClipboardPart = TextNode | { type: 'hardBreak'; source: 'block' | 'line' }

export type ParsedLearningClipboard = {
  nodes: LearningMaterialInlineNode[]
  lostFormatting: boolean
}

function safeLink(href: string | null): string | null {
  if (!href) return null
  try {
    const parsed = new URL(href)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.href
      : null
  } catch {
    return null
  }
}

function sameMarks(left: TextNode['marks'], right: TextNode['marks']): boolean {
  return JSON.stringify(left ?? []) === JSON.stringify(right ?? [])
}

function addMark(marks: Mark[], nextMark: Mark): Mark[] {
  return [...marks.filter((mark) => mark.type !== nextMark.type), nextMark]
}

function appendTextSegment(
  parts: ClipboardPart[],
  text: string,
  marks: Mark[]
): void {
  if (!text) return
  const previous = parts.at(-1)
  if (previous?.type === 'text' && sameMarks(previous.marks, marks)) {
    parts[parts.length - 1] = { ...previous, text: previous.text + text }
    return
  }
  parts.push({ type: 'text', text, ...(marks.length > 0 ? { marks } : {}) })
}

function appendHardBreak(
  parts: ClipboardPart[],
  source: 'block' | 'line'
): void {
  parts.push({ type: 'hardBreak', source })
}

function appendText(parts: ClipboardPart[], text: string, marks: Mark[]): void {
  const segments = text.split(/(\r\n|[\r\n\u0085\u2028\u2029])/u)
  for (const segment of segments) {
    if (/^(\r\n|[\r\n\u0085\u2028\u2029])$/u.test(segment))
      appendHardBreak(parts, 'line')
    else appendTextSegment(parts, segment, marks)
  }
}

function appendBlockBreak(parts: ClipboardPart[]): void {
  if (parts.length === 0 || parts.at(-1)?.type === 'hardBreak') return
  appendHardBreak(parts, 'block')
}

function toInlineNodes(parts: ClipboardPart[]): LearningMaterialInlineNode[] {
  return parts.map((part) =>
    part.type === 'hardBreak' ? { type: 'hardBreak' } : part
  )
}

const DROPPED_TAGS = new Set([
  'script',
  'style',
  'template',
  'img',
  'svg',
  'iframe',
  'object',
])

const SUPPORTED_TAGS = new Set([
  'html',
  'head',
  'body',
  'p',
  'div',
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'a',
  'br',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
])

const BLOCK_TAGS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3'])

// Tags whose structure the material editor flattens, so pasting them loses formatting.
const FLATTENED_TAGS = new Set(['li', 'ul', 'ol', 'h1', 'h2', 'h3'])

const LIST_ITEM_PREFIX = '• '

const SIMPLE_MARKS: Readonly<Record<string, Mark>> = {
  b: { type: 'bold' },
  strong: { type: 'bold' },
  i: { type: 'italic' },
  em: { type: 'italic' },
  u: { type: 'underline' },
}

type ClipboardWalk = {
  readonly parts: ClipboardPart[]
  lostFormatting: boolean
}

function hasUnsupportedFormatting(element: Element, tag: string): boolean {
  if (!SUPPORTED_TAGS.has(tag) || FLATTENED_TAGS.has(tag)) return true
  return element.hasAttribute('style') || element.hasAttribute('class')
}

function marksOf(
  walk: ClipboardWalk,
  element: Element,
  tag: string,
  marks: Mark[]
): Mark[] {
  const simpleMark = SIMPLE_MARKS[tag]
  if (simpleMark) return addMark(marks, simpleMark)
  if (tag !== 'a') return marks
  const href = safeLink(element.getAttribute('href'))
  if (href) return addMark(marks, { type: 'link', href })
  walk.lostFormatting = true
  return marks
}

function visitElement(
  walk: ClipboardWalk,
  element: Element,
  marks: Mark[]
): void {
  const tag = element.tagName.toLowerCase()
  if (DROPPED_TAGS.has(tag)) {
    walk.lostFormatting = true
    return
  }
  const nextMarks = marksOf(walk, element, tag, marks)
  if (hasUnsupportedFormatting(element, tag)) walk.lostFormatting = true
  if (tag === 'br') {
    appendHardBreak(walk.parts, 'line')
    return
  }
  const isBlock = BLOCK_TAGS.has(tag)
  if (isBlock) appendBlockBreak(walk.parts)
  if (tag === 'li') appendText(walk.parts, LIST_ITEM_PREFIX, nextMarks)
  element.childNodes.forEach((child) => visitNode(walk, child, nextMarks))
  if (isBlock) appendBlockBreak(walk.parts)
}

function visitNode(walk: ClipboardWalk, node: Node, marks: Mark[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    appendText(walk.parts, node.textContent ?? '', marks)
    return
  }
  if (node instanceof Element) visitElement(walk, node, marks)
}

function trimTrailingBlockBreaks(parts: ClipboardPart[]): void {
  let last = parts.at(-1)
  while (last?.type === 'hardBreak' && last.source === 'block') {
    parts.pop()
    last = parts.at(-1)
  }
}

function parsePlainText(plainText: string): ParsedLearningClipboard {
  const parts: ClipboardPart[] = []
  const lines = plainText.split(/\r\n|[\r\n\u0085\u2028\u2029]/u)
  lines.forEach((line, index) => {
    if (index > 0) appendHardBreak(parts, 'line')
    appendText(parts, line, [])
  })
  return { nodes: toInlineNodes(parts), lostFormatting: false }
}

export function parseLearningMaterialClipboard(
  html: string,
  plainText: string
): ParsedLearningClipboard {
  const source = html.trim()
  if (!source) return parsePlainText(plainText)

  const parsed = new DOMParser().parseFromString(source, 'text/html')
  const walk: ClipboardWalk = { parts: [], lostFormatting: false }
  parsed.body.childNodes.forEach((node) => visitNode(walk, node, []))
  trimTrailingBlockBreaks(walk.parts)
  return {
    nodes: toInlineNodes(walk.parts),
    lostFormatting: walk.lostFormatting,
  }
}
