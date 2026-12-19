import type { GapDocument, InlineMark, LearningDocument } from './test-content.schema'

/**
 * Render model for rich text. Documents are structured JSON, never HTML: the renderer turns these
 * blocks into elements with text interpolation only, so nothing from content reaches `innerHTML`.
 */
export type RichInline =
  | { kind: 'text'; key: string; text: string; marks: readonly InlineMark[] }
  | { kind: 'gap'; key: string; label: string }

export type RichParagraph = { key: string; inlines: readonly RichInline[] }

export type RichBlock =
  | { kind: 'paragraph'; key: string; paragraph: RichParagraph }
  | { kind: 'list'; key: string; ordered: boolean; items: readonly RichListItem[] }

export type RichListItem = { key: string; paragraphs: readonly RichParagraph[] }

type AnyParagraph = Extract<GapDocument['content'][number], { type: 'paragraph' }>

/** Gap IDs in the order they appear in the prompt; gaps are numbered from 1 in this order. */
export function gapOrder(document: GapDocument): string[] {
  return document.content
    .flatMap((block) =>
      block.type === 'paragraph' ? [block] : block.content.flatMap((item) => item.content)
    )
    .flatMap((paragraph) =>
      paragraph.content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : []))
    )
}

/** Visible label of gap `n`, as drawn in m04: "[1]". */
export function gapLabel(number: number): string {
  return `[${number}]`
}

function toParagraph(paragraph: AnyParagraph, key: string, gapNumbers: GapNumbers): RichParagraph {
  return {
    key,
    inlines: paragraph.content.map((node, index): RichInline => {
      const nodeKey = `${key}.${index}`
      if (node.type === 'gap') {
        const number = gapNumbers.get(node.gapId)
        return { kind: 'gap', key: nodeKey, label: number === undefined ? '[?]' : gapLabel(number) }
      }
      return {
        kind: 'text',
        key: nodeKey,
        text: node.text,
        marks: (node.marks ?? []).map(({ type }) => type),
      }
    }),
  }
}

type GapNumbers = ReadonlyMap<string, number>

export function gapNumbersOf(document: GapDocument): GapNumbers {
  return new Map(gapOrder(document).map((gapId, index) => [gapId, index + 1]))
}

/** A plain document is structurally a gap document without gaps or lists, so both render here. */
export function toRichBlocks(document: GapDocument): RichBlock[] {
  const gapNumbers = gapNumbersOf(document)
  return document.content.map((block, index): RichBlock => {
    const key = `${index}`
    if (block.type === 'paragraph') {
      return { kind: 'paragraph', key, paragraph: toParagraph(block, key, gapNumbers) }
    }
    return {
      kind: 'list',
      key,
      ordered: block.type === 'orderedList',
      items: block.content.map((item, itemIndex) => ({
        key: `${key}.${itemIndex}`,
        paragraphs: item.content.map((paragraph, paragraphIndex) =>
          toParagraph(paragraph, `${key}.${itemIndex}.${paragraphIndex}`, gapNumbers)
        ),
      })),
    }
  })
}

/** Plain text of a document (paragraphs joined by a line break), for titles and empty checks. */
export function documentText(document: LearningDocument): string {
  return document.content
    .map((paragraph) => paragraph.content.map((node) => node.text).join(''))
    .join('\n')
}

export function isBlankDocument(document: LearningDocument): boolean {
  return documentText(document).trim().length === 0
}
