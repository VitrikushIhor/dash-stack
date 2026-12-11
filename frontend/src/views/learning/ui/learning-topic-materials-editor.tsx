'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/shared/ui/core/button'
import {
  type LearningMaterialBlock,
  type LearningMaterialDocument,
  MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS,
} from '../model/learning-topic-content.schema'
import { LearningMaterialBlockEditor } from './learning-material-block-editor'
import { LearningMaterialImageUpload } from './learning-material-image-upload'

type BlockControl = 'up' | 'down' | 'remove'
type PendingFocus =
  { blockId: string; control: BlockControl } | { addHeading: true }

const BLOCK_LABEL: Readonly<Record<string, string>> = {
  bulletList: 'Bulleted list',
  orderedList: 'Numbered list',
  blockquote: 'Quote',
  figure: 'Image',
}

function blockLabel(block: LearningMaterialBlock): string {
  if (block.type === 'heading') return `Heading ${block.level}`
  return BLOCK_LABEL[block.type] ?? 'Paragraph'
}

// After a move to either end, the button that moved the block disappears from its
// position; keep focus on the opposite move button of the same block.
function focusAfterMove(
  blockId: string,
  destination: number,
  lastIndex: number
): PendingFocus | null {
  if (destination === 0) return { blockId, control: 'down' }
  if (destination === lastIndex) return { blockId, control: 'up' }
  return null
}

function moveItem<T>(items: T[], index: number, offset: -1 | 1): T[] {
  const destination = index + offset
  if (destination < 0 || destination >= items.length) return items
  const next = [...items]
  const [block] = next.splice(index, 1)
  if (block) next.splice(destination, 0, block)
  return next
}

export function LearningTopicMaterialsEditor({
  materials,
  onChange,
  onUploadStateChange,
}: {
  materials: LearningMaterialDocument
  onChange: (materials: LearningMaterialDocument) => void
  onUploadStateChange?: (isUploading: boolean) => void
}) {
  const [blockIds, setBlockIds] = useState(() =>
    materials.content.map(() => crypto.randomUUID())
  )
  const moveButtonRefs = useRef(
    new Map<string, Partial<Record<BlockControl, HTMLButtonElement | null>>>()
  )
  const pendingFocus = useRef<PendingFocus | null>(null)
  const addHeadingButtonRef = useRef<HTMLButtonElement | null>(null)
  const [activeUploadIds, setActiveUploadIds] = useState<ReadonlySet<string>>(
    () => new Set()
  )
  const activeUploadIdsRef = useRef(new Set<string>())
  const isUploading = activeUploadIds.size > 0
  const imageCount = materials.content.filter(
    (block) => block.type === 'figure'
  ).length
  const imageLimitReached = imageCount >= MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS

  const updateUploadState = useCallback(
    (uploadId: string, pending: boolean) => {
      const next = new Set(activeUploadIdsRef.current)
      if (pending) next.add(uploadId)
      else next.delete(uploadId)
      activeUploadIdsRef.current = next
      setActiveUploadIds(next)
      onUploadStateChange?.(next.size > 0)
    },
    [onUploadStateChange]
  )

  useLayoutEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    pendingFocus.current = null
    if ('addHeading' in pending) {
      addHeadingButtonRef.current?.focus()
      return
    }
    moveButtonRefs.current.get(pending.blockId)?.[pending.control]?.focus()
  }, [blockIds])

  const updateBlocks = (
    content: LearningMaterialBlock[],
    nextIds: string[] = blockIds
  ) => {
    setBlockIds(nextIds)
    onChange({ ...materials, content })
  }

  const addBlock = (block: LearningMaterialBlock) =>
    updateBlocks(
      [...materials.content, block],
      [...blockIds, crypto.randomUUID()]
    )

  const moveBlock = (index: number, offset: -1 | 1) => {
    const destination = index + offset
    const blockId = blockIds[index]
    if (!blockId) return

    pendingFocus.current = focusAfterMove(
      blockId,
      destination,
      materials.content.length - 1
    )

    updateBlocks(
      moveItem(materials.content, index, offset),
      moveItem(blockIds, index, offset)
    )
  }

  const removeBlock = (index: number) => {
    const blockId = blockIds[index + 1] ?? blockIds[index - 1]
    pendingFocus.current = blockId
      ? { blockId, control: 'remove' }
      : { addHeading: true }
    updateBlocks(
      materials.content.filter((_, blockIndex) => blockIndex !== index),
      blockIds.filter((_, blockIndex) => blockIndex !== index)
    )
  }

  const setMoveButtonRef =
    (blockId: string, direction: 'up' | 'down' | 'remove') =>
    (button: HTMLButtonElement | null) => {
      const refs = moveButtonRefs.current.get(blockId) ?? {}
      refs[direction] = button
      if (refs.up == null && refs.down == null) {
        moveButtonRefs.current.delete(blockId)
      } else {
        moveButtonRefs.current.set(blockId, refs)
      }
    }

  return (
    <section className='space-y-5 rounded-xl border p-5'>
      <div>
        <h2 className='text-xl font-semibold'>Learning materials</h2>
        <p className='text-muted-foreground mt-1 text-sm'>
          Arrange text blocks in the order learners should read them. Existing
          formatting and attached images are preserved when you edit a block.
        </p>
      </div>
      <output className='text-muted-foreground block text-sm'>
        {imageCount} of {MAX_TOPIC_MATERIAL_IMAGE_INSERTIONS} images used.
      </output>
      {imageLimitReached && (
        <p className='text-muted-foreground text-sm'>
          Image limit reached. Remove an image before adding another.
        </p>
      )}
      <fieldset
        disabled={isUploading}
        className='min-w-0 space-y-5 border-0 p-0 disabled:opacity-80'
      >
        <legend className='sr-only'>Topic material blocks</legend>
        {materials.content.length === 0 && (
          <p className='text-muted-foreground rounded-md border border-dashed p-5 text-sm'>
            No material blocks yet. Add a heading, paragraph, list, or quote.
          </p>
        )}
        <ol className='space-y-4'>
          {materials.content.map((block, index) => {
            const blockId = blockIds[index] ?? `material-${index}`

            return (
              <li key={blockId} className='rounded-lg border p-4'>
                <div className='mb-4 flex flex-wrap items-center justify-between gap-2'>
                  <h3 className='font-medium'>{blockLabel(block)}</h3>
                  <div className='flex gap-1'>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={`Move material block ${index + 1} up`}
                      disabled={index === 0}
                      ref={setMoveButtonRef(blockId, 'up')}
                      onClick={() => moveBlock(index, -1)}
                    >
                      Move up
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={`Move material block ${index + 1} down`}
                      disabled={index === materials.content.length - 1}
                      ref={setMoveButtonRef(blockId, 'down')}
                      onClick={() => moveBlock(index, 1)}
                    >
                      Move down
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={`Remove material block ${index + 1}`}
                      ref={setMoveButtonRef(blockId, 'remove')}
                      onClick={() => removeBlock(index)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
                <LearningMaterialBlockEditor
                  block={block}
                  onImageUploadStateChange={updateUploadState}
                  onChange={(nextBlock) =>
                    updateBlocks(
                      materials.content.map((current, blockIndex) =>
                        blockIndex === index ? nextBlock : current
                      )
                    )
                  }
                />
              </li>
            )
          })}
        </ol>
        <div className='flex flex-wrap gap-2 border-t pt-4'>
          <LearningMaterialImageUpload
            label='Add image'
            disabled={imageLimitReached}
            onUploadStateChange={updateUploadState}
            onUploaded={(media) =>
              addBlock({ type: 'figure', assetId: media.id, caption: '' })
            }
          />
          <Button
            type='button'
            variant='outline'
            ref={addHeadingButtonRef}
            onClick={() =>
              addBlock({
                type: 'heading',
                level: 2,
                content: [{ type: 'text', text: '' }],
              })
            }
          >
            Add heading
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              addBlock({
                type: 'paragraph',
                content: [{ type: 'text', text: '' }],
              })
            }
          >
            Add paragraph
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              addBlock({
                type: 'bulletList',
                content: [
                  {
                    type: 'listItem',
                    content: [{ type: 'paragraph', content: [] }],
                  },
                ],
              })
            }
          >
            Add bulleted list
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              addBlock({
                type: 'orderedList',
                content: [
                  {
                    type: 'listItem',
                    content: [{ type: 'paragraph', content: [] }],
                  },
                ],
              })
            }
          >
            Add numbered list
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              addBlock({
                type: 'blockquote',
                content: [{ type: 'paragraph', content: [] }],
              })
            }
          >
            Add quote
          </Button>
        </div>
      </fieldset>
    </section>
  )
}
