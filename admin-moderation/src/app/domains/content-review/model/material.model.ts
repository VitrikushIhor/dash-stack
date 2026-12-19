import type { InlineMark } from './test-content.schema'
import type {
  MaterialDocument,
  MaterialHeadingLevel,
  MaterialInlineNode,
  MaterialList,
  MaterialParagraph,
} from './topic-content.schema'

/**
 * Render model of topic materials (logic map §5, m07). Like `rich-text.model.ts`, the document is
 * structured JSON turned into blocks that the renderer shows with interpolation only; nothing from
 * content ever reaches `innerHTML`.
 */
export type MaterialInline =
  | {
      kind: 'text'
      key: string
      text: string
      marks: readonly InlineMark[]
      /** A safe absolute http(s) URL, or `null` when the text has no link or an unsafe one. */
      href: string | null
    }
  | { kind: 'break'; key: string }

export type MaterialTextBlock = { key: string; inlines: readonly MaterialInline[] }

export type MaterialListBlock = {
  kind: 'list'
  key: string
  ordered: boolean
  /** 0 for a top-level list; nested bullet lists use a different marker (m07). */
  depth: number
  items: readonly MaterialListItem[]
}

export type MaterialListItem = {
  key: string
  children: readonly (
    { kind: 'paragraph'; key: string; inlines: readonly MaterialInline[] } | MaterialListBlock
  )[]
}

export type MaterialBlock =
  | { kind: 'paragraph'; key: string; inlines: readonly MaterialInline[] }
  | {
      kind: 'heading'
      key: string
      level: MaterialHeadingLevel
      inlines: readonly MaterialInline[]
    }
  | MaterialListBlock
  | { kind: 'quote'; key: string; paragraphs: readonly MaterialTextBlock[] }
  | { kind: 'figure'; key: string; assetId: string; caption: string }

export type MaterialFigure = Extract<MaterialBlock, { kind: 'figure' }>

const SAFE_LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:'])

/**
 * The link target to render, or `null`. Only absolute `http:` and `https:` URLs pass, so
 * `javascript:`, `data:`, `vbscript:`, relative and protocol-relative values never become a link.
 */
export function safeLinkHref(href: string): string | null {
  try {
    const url = new URL(href.trim())
    return SAFE_LINK_PROTOCOLS.has(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

function toInlines(nodes: readonly MaterialInlineNode[], key: string): MaterialInline[] {
  return nodes.map((node, index): MaterialInline => {
    const nodeKey = `${key}.${index}`
    if (node.type === 'hardBreak') return { kind: 'break', key: nodeKey }
    const marks = node.marks ?? []
    const link = marks.find((mark) => mark.type === 'link')
    return {
      kind: 'text',
      key: nodeKey,
      text: node.text,
      marks: marks.flatMap((mark) => (mark.type === 'link' ? [] : [mark.type])),
      href: link === undefined ? null : safeLinkHref(link.href),
    }
  })
}

function toParagraph(paragraph: MaterialParagraph, key: string): MaterialTextBlock {
  return { key, inlines: toInlines(paragraph.content, key) }
}

function toList(list: MaterialList, key: string, depth: number): MaterialListBlock {
  return {
    kind: 'list',
    key,
    ordered: list.type === 'orderedList',
    depth,
    items: list.content.map((item, itemIndex) => {
      const itemKey = `${key}.${itemIndex}`
      return {
        key: itemKey,
        children: item.content.map((child, childIndex) => {
          const childKey = `${itemKey}.${childIndex}`
          return child.type === 'paragraph'
            ? { kind: 'paragraph' as const, ...toParagraph(child, childKey) }
            : toList(child, childKey, depth + 1)
        }),
      }
    }),
  }
}

export function toMaterialBlocks(document: MaterialDocument): MaterialBlock[] {
  return document.content.map((block, index): MaterialBlock => {
    const key = `${index}`
    switch (block.type) {
      case 'paragraph':
        return { kind: 'paragraph', ...toParagraph(block, key) }
      case 'heading':
        return { kind: 'heading', key, level: block.level, inlines: toInlines(block.content, key) }
      case 'blockquote':
        return {
          kind: 'quote',
          key,
          paragraphs: block.content.map((paragraph, paragraphIndex) =>
            toParagraph(paragraph, `${key}.${paragraphIndex}`)
          ),
        }
      case 'figure':
        return { kind: 'figure', key, assetId: block.assetId, caption: block.caption }
      default:
        return toList(block, key, 0)
    }
  })
}
