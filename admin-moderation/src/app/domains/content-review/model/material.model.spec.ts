import { describe, expect, it } from 'vitest'
import { safeLinkHref, toMaterialBlocks } from './material.model'
import { materialDocumentSchema, type MaterialDocument } from './topic-content.schema'

describe('safeLinkHref', () => {
  it.each([
    ['https://example.com/grammar', 'https://example.com/grammar'],
    ['http://example.com', 'http://example.com/'],
    ['  https://example.com/a b  ', 'https://example.com/a%20b'],
  ])('should keep the http(s) URL %s', (href, expected) => {
    expect(safeLinkHref(href)).toBe(expected)
  })

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'mailto:someone@example.com',
    '//evil.example.com',
    '/relative/path',
    'example.com',
    '',
  ])('should reject %s', (href) => {
    expect(safeLinkHref(href)).toBeNull()
  })
})

describe('toMaterialBlocks', () => {
  const document: MaterialDocument = materialDocumentSchema.parse({
    schemaVersion: 1,
    type: 'doc',
    content: [
      { type: 'heading', level: 2, content: [{ type: 'text', text: 'Uses' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'guide',
            marks: [{ type: 'bold' }, { type: 'link', href: 'javascript:alert(1)' }],
          },
          { type: 'hardBreak' },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'one' }] },
              {
                type: 'orderedList',
                content: [
                  {
                    type: 'listItem',
                    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'two' }] }],
                  },
                ],
              },
            ],
          },
        ],
      },
      { type: 'figure', assetId: 'asset-1', caption: 'Map' },
    ],
  })

  it('should keep the heading level and split link from formatting marks', () => {
    const [heading, paragraph] = toMaterialBlocks(document)

    expect(heading).toMatchObject({ kind: 'heading', level: 2 })
    expect(paragraph).toEqual({
      kind: 'paragraph',
      key: '1',
      inlines: [
        { kind: 'text', key: '1.0', text: 'guide', marks: ['bold'], href: null },
        { kind: 'break', key: '1.1' },
      ],
    })
  })

  it('should give nested lists their depth and keep figures', () => {
    const [, , list, figure] = toMaterialBlocks(document)

    expect(list).toMatchObject({ kind: 'list', ordered: false, depth: 0 })
    expect(list?.kind === 'list' && list.items[0]?.children[1]).toMatchObject({
      kind: 'list',
      ordered: true,
      depth: 1,
    })
    expect(figure).toEqual({ kind: 'figure', key: '3', assetId: 'asset-1', caption: 'Map' })
  })
})
