import {
  type GapLearningDocument,
  type GapPromptParagraph,
  type LearningDocument,
  gapIdsFromDocument,
} from './learning-content.schema'

type GapPromptInlineNode = GapPromptParagraph['content'][number]

export const GAP_PLACEHOLDER = '[Gap]'

const GAP_MARKER_PATTERN = /\[Gap (\d+)\]/gu

const BULLET_MARKER = '- '

const LIST_MARKER_PATTERN = /^(?:- |(\d+)\. )/u

const LIST_CONTINUATION_INDENT = '  '

function gapMarker(gapNumber: number | string): string {
  return `[Gap ${gapNumber}]`
}

export function renderGapPrompt(document: GapLearningDocument): string {
  const gapNumbers = new Map(
    gapIdsFromDocument(document).map((id, index) => [id, index + 1])
  )
  return document.content
    .flatMap((block) =>
      block.type === 'paragraph'
        ? [renderGapParagraph(block, gapNumbers)]
        : block.content.flatMap((item, index) =>
            item.content.map(
              (paragraph, paragraphIndex) =>
                `${listParagraphPrefix(block.type, index, paragraphIndex)}${renderGapParagraph(paragraph, gapNumbers)}`
            )
          )
    )
    .join('\n')
}

function renderGapParagraph(
  paragraph: GapPromptParagraph,
  gapNumbers: ReadonlyMap<string, number>
): string {
  return paragraph.content
    .map((node) =>
      node.type === 'text'
        ? node.text
        : gapMarker(gapNumbers.get(node.gapId) ?? '')
    )
    .join('')
}

type GapPromptBlock = GapLearningDocument['content'][number]

type GapPromptList = Exclude<GapPromptBlock, { type: 'paragraph' }>

export function parseGapPrompt(
  value: string,
  previous: GapLearningDocument,
  addedGapId?: string
): GapLearningDocument {
  const existingGapIds = gapIdsFromDocument(previous)
  // Each marker number claims its gap once; a repeated marker stays text.
  const unclaimedGapIds = new Map(
    existingGapIds.map((id, index) => [index + 1, id])
  )
  if (addedGapId) unclaimedGapIds.set(existingGapIds.length + 1, addedGapId)
  const lines = value.length === 0 ? [] : value.split(/\r?\n/u)
  const content = lines.reduce<GapPromptBlock[]>(
    (blocks, line) => appendPromptLine(blocks, line, unclaimedGapIds),
    []
  )
  return { schemaVersion: 1, type: 'doc', content }
}

function appendPromptLine(
  blocks: GapPromptBlock[],
  line: string,
  unclaimedGapIds: Map<number, string>
): GapPromptBlock[] {
  const parse = (text: string) => ({
    type: 'paragraph' as const,
    content: parseGapPromptLine(text, unclaimedGapIds),
  })
  const previousBlock = blocks.at(-1)
  const isContinuation =
    line.startsWith(LIST_CONTINUATION_INDENT) &&
    previousBlock !== undefined &&
    previousBlock.type !== 'paragraph' &&
    previousBlock.content.length > 0
  if (isContinuation)
    return [
      ...blocks.slice(0, -1),
      appendToLastItem(
        previousBlock,
        parse(line.slice(LIST_CONTINUATION_INDENT.length))
      ),
    ]
  const listMarker = LIST_MARKER_PATTERN.exec(line)
  if (!listMarker) return [...blocks, parse(line)]
  const type = line.startsWith(BULLET_MARKER) ? 'bulletList' : 'orderedList'
  const item = {
    type: 'listItem' as const,
    content: [parse(line.slice(listMarker[0].length))],
  }
  if (previousBlock?.type === type)
    return [
      ...blocks.slice(0, -1),
      { ...previousBlock, content: [...previousBlock.content, item] },
    ]
  return [...blocks, { type, content: [item] }]
}

function appendToLastItem(
  list: GapPromptList,
  paragraph: GapPromptParagraph
): GapPromptList {
  const lastItem = list.content.at(-1)
  if (!lastItem) return list
  return {
    ...list,
    content: [
      ...list.content.slice(0, -1),
      { ...lastItem, content: [...lastItem.content, paragraph] },
    ],
  }
}

function parseGapPromptLine(
  line: string,
  unclaimedGapIds: Map<number, string>
): GapPromptInlineNode[] {
  const nodes: GapPromptInlineNode[] = []
  let lastIndex = 0
  for (const match of line.matchAll(GAP_MARKER_PATTERN)) {
    const index = match.index
    const marker = match[0]
    const gapNumber = Number(match[1])
    const gapId = unclaimedGapIds.get(gapNumber)
    if (gapId === undefined) continue
    unclaimedGapIds.delete(gapNumber)
    if (index > lastIndex)
      nodes.push({ type: 'text', text: line.slice(lastIndex, index) })
    nodes.push({ type: 'gap', gapId })
    lastIndex = index + marker.length
  }
  if (lastIndex < line.length)
    nodes.push({ type: 'text', text: line.slice(lastIndex) })
  return nodes
}

export function stripGapNodes(document: GapLearningDocument): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: document.content.flatMap((block) => {
      if (block.type === 'paragraph') return [stripGapParagraph(block)]
      return block.content.flatMap((item, itemIndex) =>
        item.content.map((paragraph, paragraphIndex) =>
          stripGapParagraph(
            paragraph,
            listParagraphPrefix(block.type, itemIndex, paragraphIndex)
          )
        )
      )
    }),
  }
}

function listParagraphPrefix(
  listType: GapPromptList['type'],
  itemIndex: number,
  paragraphIndex: number
): string {
  if (paragraphIndex > 0) return LIST_CONTINUATION_INDENT
  return listType === 'bulletList' ? BULLET_MARKER : `${itemIndex + 1}. `
}

function stripGapParagraph(
  paragraph: GapPromptParagraph,
  prefix = ''
): LearningDocument['content'][number] {
  const content = paragraph.content.flatMap((node) =>
    node.type === 'text' ? [{ type: 'text' as const, text: node.text }] : []
  )
  const firstNode = content[0]
  if (prefix) {
    if (firstNode)
      content[0] = { ...firstNode, text: `${prefix}${firstNode.text}` }
    else content.push({ type: 'text', text: prefix })
  }
  return {
    type: 'paragraph',
    content,
  }
}

type TextEdit = {
  readonly start: number
  readonly previousEnd: number
  readonly inserted: string
}

function commonPrefixLength(a: string, b: string, limit: number): number {
  let length = 0
  while (length < limit && a[length] === b[length]) length += 1
  return length
}

function commonSuffixLength(a: string, b: string, limit: number): number {
  let length = 0
  while (
    length < limit &&
    a[a.length - 1 - length] === b[b.length - 1 - length]
  )
    length += 1
  return length
}

/**
 * Finds the replaced range. The caret position after the edit disambiguates
 * repeated characters, e.g. typing `[` right before `[Gap 1]`.
 */

function diffEdit(previous: string, next: string, cursor: number): TextEdit {
  const caretSuffix = next.length - cursor
  const caretSuffixMatches =
    caretSuffix >= 0 &&
    caretSuffix <= previous.length &&
    previous.endsWith(next.slice(cursor))
  const shorterLength = Math.min(previous.length, next.length)
  const suffix = caretSuffixMatches
    ? caretSuffix
    : commonSuffixLength(previous, next, shorterLength)
  const start = commonPrefixLength(previous, next, shorterLength - suffix)
  return {
    start,
    previousEnd: previous.length - suffix,
    inserted: next.slice(start, next.length - suffix),
  }
}

/**
 * Treats `[Gap N]` markers as atomic: an edit that changes part of a marker
 * removes the whole marker, so the remaining markers keep their gap settings.
 */

export function applyGapPromptEdit(
  previous: string,
  next: string,
  cursor = next.length
): { readonly value: string; readonly cursor: number } {
  const edit = diffEdit(previous, next, cursor)
  let start = edit.start
  let end = edit.previousEnd
  for (const match of previous.matchAll(GAP_MARKER_PATTERN)) {
    const markerStart = match.index
    const markerEnd = markerStart + match[0].length
    const overlapsMarker =
      edit.start < markerEnd && edit.previousEnd > markerStart
    if (!overlapsMarker) continue
    start = Math.min(start, markerStart)
    end = Math.max(end, markerEnd)
  }
  return {
    value: `${previous.slice(0, start)}${edit.inserted}${previous.slice(end)}`,
    cursor: start + edit.inserted.length,
  }
}

export function insertGapPlaceholder(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  gapNumber: number
): { readonly value: string; readonly cursor: number } {
  const marker = gapMarker(gapNumber)
  const next = `${value.slice(0, selectionStart)}${marker}${value.slice(selectionEnd)}`
  return { value: next, cursor: selectionStart + marker.length }
}
