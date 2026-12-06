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

export function parseLearningMaterialClipboard(
  html: string,
  plainText: string
): ParsedLearningClipboard {
  const parts: ClipboardPart[] = []
  let lostFormatting = false
  const source = html.trim()

  if (!source) {
    const lines = plainText.split(/\r\n|[\r\n\u0085\u2028\u2029]/u)
    lines.forEach((line, index) => {
      if (index > 0) appendHardBreak(parts, 'line')
      appendText(parts, line, [])
    })
    return { nodes: toInlineNodes(parts), lostFormatting: false }
  }

  const parsed = new DOMParser().parseFromString(source, 'text/html')
  const visit = (node: Node, marks: Mark[]): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(parts, node.textContent ?? '', marks)
      return
    }
    if (!(node instanceof Element)) return
    const tag = node.tagName.toLowerCase()
    if (
      [
        'script',
        'style',
        'template',
        'img',
        'svg',
        'iframe',
        'object',
      ].includes(tag)
    ) {
      lostFormatting = true
      return
    }

    let nextMarks = marks
    if (tag === 'b' || tag === 'strong')
      nextMarks = addMark(nextMarks, { type: 'bold' })
    else if (tag === 'i' || tag === 'em')
      nextMarks = addMark(nextMarks, { type: 'italic' })
    else if (tag === 'u') nextMarks = addMark(nextMarks, { type: 'underline' })
    else if (tag === 'a') {
      const href = safeLink(node.getAttribute('href'))
      if (href) nextMarks = addMark(nextMarks, { type: 'link', href })
      else lostFormatting = true
    }

    if (node.hasAttribute('style') || node.hasAttribute('class'))
      lostFormatting = true
    if (
      ![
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
      ].includes(tag)
    )
      lostFormatting = true

    if (tag === 'br') {
      appendHardBreak(parts, 'line')
      return
    }
    const isBlock = ['p', 'div', 'li', 'h1', 'h2', 'h3'].includes(tag)
    if (isBlock) appendBlockBreak(parts)
    if (tag === 'li') {
      lostFormatting = true
      appendText(parts, '• ', nextMarks)
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') lostFormatting = true
    node.childNodes.forEach((child) => visit(child, nextMarks))
    if (isBlock) appendBlockBreak(parts)
    if (tag === 'ul' || tag === 'ol') lostFormatting = true
  }

  parsed.body.childNodes.forEach((node) => visit(node, []))
  while (true) {
    const last = parts.at(-1)
    if (last?.type !== 'hardBreak' || last.source !== 'block') break
    parts.pop()
  }
  return { nodes: toInlineNodes(parts), lostFormatting }
}
