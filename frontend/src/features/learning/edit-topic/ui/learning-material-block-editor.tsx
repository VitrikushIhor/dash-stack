'use client'

import Image from 'next/image'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import {
  type LearningMaterialBlock,
  type LearningMaterialInlineNode,
} from '@/entities/learning'
import { LearningMaterialImageUpload } from './learning-material-image-upload'
import { LearningMaterialInlineEditor } from './learning-material-inline-editor'

const HEADING_LEVELS = [1, 2, 3] as const
// Intrinsic size hint for the preview; CSS keeps the image within its container.
const FIGURE_PREVIEW_SIZE = { WIDTH: 1200, HEIGHT: 800 } as const
function emptyParagraph(): Extract<
  LearningMaterialBlock,
  { type: 'paragraph' }
> {
  return { type: 'paragraph', content: [] }
}

function updateAt<T>(items: T[], index: number, update: (item: T) => T): T[] {
  return items.map((item, itemIndex) =>
    itemIndex === index ? update(item) : item
  )
}

function removeAt<T>(items: T[], index: number): T[] {
  return items.filter((_, itemIndex) => itemIndex !== index)
}

function ParagraphFields({
  content,
  onChange,
}: {
  content: LearningMaterialInlineNode[]
  onChange: (content: LearningMaterialInlineNode[]) => void
}) {
  return <LearningMaterialInlineEditor nodes={content} onChange={onChange} />
}

export function LearningMaterialBlockEditor<T extends LearningMaterialBlock>({
  block,
  onChange,
  onImageUploadStateChange,
}: {
  block: T
  onChange: (block: T) => void
  onImageUploadStateChange?: (uploadId: string, isUploading: boolean) => void
}) {
  if (block.type === 'paragraph') {
    return (
      <ParagraphFields
        content={block.content}
        onChange={(content) => onChange({ ...block, content })}
      />
    )
  }

  if (block.type === 'heading') {
    return (
      <div className='space-y-3'>
        <label className='block space-y-1 text-sm font-medium'>
          <span>Heading level</span>
          <select
            aria-label='Heading level'
            className='border-input dark:bg-input/30 h-9 rounded-md border bg-transparent px-2'
            value={block.level}
            onChange={(event) =>
              onChange({ ...block, level: Number(event.target.value) })
            }
          >
            {HEADING_LEVELS.map((level) => (
              <option key={level} value={level}>
                Heading {level}
              </option>
            ))}
          </select>
        </label>
        <ParagraphFields
          content={block.content}
          onChange={(content) => onChange({ ...block, content })}
        />
      </div>
    )
  }

  if (block.type === 'blockquote') {
    return (
      <div className='border-primary/40 bg-muted/50 space-y-3 rounded-r-md border-l-4 py-2 pl-4'>
        {block.content.map((paragraph, index) => (
          <section key={`quote-${index}`} className='space-y-2'>
            <ParagraphFields
              content={paragraph.content}
              onChange={(content) =>
                onChange({
                  ...block,
                  content: updateAt(block.content, index, (item) => ({
                    ...item,
                    content,
                  })),
                })
              }
            />
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={() =>
                onChange({ ...block, content: removeAt(block.content, index) })
              }
            >
              Remove quote paragraph
            </Button>
          </section>
        ))}
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() =>
            onChange({
              ...block,
              content: [...block.content, emptyParagraph()],
            })
          }
        >
          Add quote paragraph
        </Button>
      </div>
    )
  }

  if (block.type === 'figure') {
    return (
      <div className='space-y-2'>
        <Image
          src={`/api/proxy/learning/media/${encodeURIComponent(block.assetId)}`}
          alt={block.caption || 'Topic image'}
          width={FIGURE_PREVIEW_SIZE.WIDTH}
          height={FIGURE_PREVIEW_SIZE.HEIGHT}
          unoptimized
          className='max-h-80 max-w-full rounded-md object-contain'
        />
        <LearningMaterialImageUpload
          label='Replace image'
          onUploadStateChange={onImageUploadStateChange}
          onUploaded={(media) => onChange({ ...block, assetId: media.id })}
        />
        <label className='block space-y-1 text-sm font-medium'>
          Image caption
          <Input
            value={block.caption}
            onChange={(event) =>
              onChange({ ...block, caption: event.target.value })
            }
          />
        </label>
      </div>
    )
  }

  const items = block.content
  type ListChildren = (typeof items)[number]['content']
  const updateItem = (
    itemIndex: number,
    update: (children: ListChildren) => ListChildren
  ) =>
    onChange({
      ...block,
      content: updateAt(items, itemIndex, (item) => ({
        ...item,
        content: update(item.content),
      })),
    })

  return (
    <div className='space-y-3'>
      {block.content.map((item, itemIndex) => (
        <section key={`item-${itemIndex}`} className='rounded-md border p-3'>
          <h4 className='mb-3 font-medium'>List item {itemIndex + 1}</h4>
          <div className='space-y-4'>
            {item.content.map((child, childIndex) => (
              <div
                key={`child-${childIndex}`}
                className='bg-muted/30 rounded-md p-3'
              >
                <LearningMaterialBlockEditor
                  block={child}
                  onImageUploadStateChange={onImageUploadStateChange}
                  onChange={(nextChild) =>
                    updateItem(itemIndex, (children) =>
                      updateAt(children, childIndex, () => nextChild)
                    )
                  }
                />
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='mt-2'
                  onClick={() =>
                    updateItem(itemIndex, (children) =>
                      removeAt(children, childIndex)
                    )
                  }
                >
                  Remove list content block
                </Button>
              </div>
            ))}
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() =>
                updateItem(itemIndex, (children) => [
                  ...children,
                  emptyParagraph(),
                ])
              }
            >
              Add list text
            </Button>
          </div>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='mt-3'
            onClick={() =>
              onChange({
                ...block,
                content: removeAt(block.content, itemIndex),
              })
            }
          >
            Remove list item
          </Button>
        </section>
      ))}
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={() =>
          onChange({
            ...block,
            content: [
              ...block.content,
              { type: 'listItem', content: [emptyParagraph()] },
            ],
          })
        }
      >
        Add list item
      </Button>
    </div>
  )
}
