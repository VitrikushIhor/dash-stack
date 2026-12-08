'use client'

import Image from 'next/image'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import type {
  LearningMaterialBlock,
  LearningMaterialInlineNode,
} from '../model/learning-topic-content.schema'
import { LearningMaterialImageUpload } from './learning-material-image-upload'
import { LearningMaterialInlineEditor } from './learning-material-inline-editor'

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
          Heading level
          <select
            aria-label='Heading level'
            className='border-input bg-background h-9 rounded-md border px-2'
            value={block.level}
            onChange={(event) =>
              onChange({ ...block, level: Number(event.target.value) })
            }
          >
            <option value={1}>Heading 1</option>
            <option value={2}>Heading 2</option>
            <option value={3}>Heading 3</option>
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
      <div className='space-y-3 border-l-2 pl-4'>
        {block.content.map((paragraph, index) => (
          <section key={`quote-${index}`} className='space-y-2'>
            <ParagraphFields
              content={paragraph.content}
              onChange={(content) =>
                onChange({
                  ...block,
                  content: block.content.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, content } : item
                  ),
                })
              }
            />
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={() =>
                onChange({
                  ...block,
                  content: block.content.filter(
                    (_, itemIndex) => itemIndex !== index
                  ),
                })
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
              content: [...block.content, { type: 'paragraph', content: [] }],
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
          width={1200}
          height={800}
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
                    onChange({
                      ...block,
                      content: block.content.map(
                        (currentItem, currentItemIndex) =>
                          currentItemIndex === itemIndex
                            ? {
                                ...currentItem,
                                content: currentItem.content.map(
                                  (currentChild, currentChildIndex) =>
                                    currentChildIndex === childIndex
                                      ? nextChild
                                      : currentChild
                                ),
                              }
                            : currentItem
                      ),
                    })
                  }
                />
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='mt-2'
                  onClick={() =>
                    onChange({
                      ...block,
                      content: block.content.map(
                        (currentItem, currentItemIndex) =>
                          currentItemIndex === itemIndex
                            ? {
                                ...currentItem,
                                content: currentItem.content.filter(
                                  (_, currentChildIndex) =>
                                    currentChildIndex !== childIndex
                                ),
                              }
                            : currentItem
                      ),
                    })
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
                onChange({
                  ...block,
                  content: block.content.map((currentItem, currentItemIndex) =>
                    currentItemIndex === itemIndex
                      ? {
                          ...currentItem,
                          content: [
                            ...currentItem.content,
                            { type: 'paragraph', content: [] },
                          ],
                        }
                      : currentItem
                  ),
                })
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
                content: block.content.filter(
                  (_, index) => index !== itemIndex
                ),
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
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [] }],
              },
            ],
          })
        }
      >
        Add list item
      </Button>
    </div>
  )
}
