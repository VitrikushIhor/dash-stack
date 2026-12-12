import { describe, expect, it } from 'vitest'
import { learningTopicDraftContentSchema } from './learning-topic-content.schema'

const validMaterial = {
  schemaVersion: 1,
  type: 'doc',
  content: [
    {
      type: 'heading',
      level: 2,
      content: [
        { type: 'text', text: 'Future forms', marks: [{ type: 'bold' }] },
      ],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'We use ' },
        { type: 'text', text: 'will', marks: [{ type: 'italic' }] },
        { type: 'hardBreak' },
        { type: 'text', text: 'to talk about predictions.' },
      ],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Example' }] },
          ],
        },
      ],
    },
    { type: 'figure', assetId: 'asset-1', caption: 'Timeline' },
  ],
}

const validDraft = {
  schemaVersion: 1,
  title: 'Future forms',
  description: 'Learn future forms.',
  englishLevel: 'B1',
  materials: validMaterial,
}

describe('learningTopicDraftSchema', () => {
  it('preserves the complete structured material document', () => {
    expect(learningTopicDraftContentSchema.parse(validDraft)).toEqual(
      validDraft
    )
  })

  it('rejects unsupported material nodes instead of silently stripping them', () => {
    const draft = {
      ...validDraft,
      materials: {
        ...validMaterial,
        content: [{ type: 'video', url: 'https://example.com/video' }],
      },
    }

    expect(learningTopicDraftContentSchema.safeParse(draft).success).toBe(false)
  })

  it('rejects more than fifty material images', () => {
    const draft = {
      ...validDraft,
      materials: {
        ...validMaterial,
        content: Array.from({ length: 51 }, (_, index) => ({
          type: 'figure' as const,
          assetId: `asset-${index}`,
          caption: '',
        })),
      },
    }

    expect(learningTopicDraftContentSchema.safeParse(draft).success).toBe(false)
  })

  it('rejects unknown topic fields at the API boundary', () => {
    expect(
      learningTopicDraftContentSchema.safeParse({
        ...validDraft,
        ownerUserId: 'user-1',
      }).success
    ).toBe(false)
  })

  it('rejects an incomplete link without throwing during validation', () => {
    const draft = {
      ...validDraft,
      materials: {
        schemaVersion: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'unfinished link',
                marks: [{ type: 'link', href: 'http://' }],
              },
            ],
          },
        ],
      },
    }

    expect(() => learningTopicDraftContentSchema.safeParse(draft)).not.toThrow()
    expect(learningTopicDraftContentSchema.safeParse(draft).success).toBe(false)
  })
})
