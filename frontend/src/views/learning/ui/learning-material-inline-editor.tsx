'use client'

import { type ClipboardEvent, useLayoutEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import type { LearningMaterialInlineNode } from '../model/learning-topic-content.schema'
import { parseLearningMaterialClipboard } from '../model/parse-learning-material-clipboard'

type InlineMark = { type: 'bold' | 'italic' | 'underline' }
type TextNode = Extract<LearningMaterialInlineNode, { type: 'text' }>

function textValueToNodes(
  value: string,
  marks?: TextNode['marks']
): LearningMaterialInlineNode[] {
  const textNode = (text: string): TextNode =>
    marks === undefined ? { type: 'text', text } : { type: 'text', text, marks }

  return value
    .split(/\r\n|[\r\n\u0085\u2028\u2029]/u)
    .flatMap((text, index) =>
      index === 0
        ? [textNode(text)]
        : [{ type: 'hardBreak' as const }, textNode(text)]
    )
}

export function LearningMaterialInlineEditor({
  nodes,
  onChange,
}: {
  nodes: LearningMaterialInlineNode[]
  onChange: (nodes: LearningMaterialInlineNode[]) => void
}) {
  const isEmpty = nodes.length === 0
  const editorNodes: LearningMaterialInlineNode[] = isEmpty
    ? [{ type: 'text', text: '' }]
    : nodes
  const textAreaRefs = useRef(new Map<number, HTMLTextAreaElement>())
  const pendingCursor = useRef<{ nodeIndex: number; offset: number } | null>(
    null
  )

  useLayoutEffect(() => {
    const cursor = pendingCursor.current
    if (!cursor) return
    pendingCursor.current = null
    const textarea = textAreaRefs.current.get(cursor.nodeIndex)
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(cursor.offset, cursor.offset)
  }, [nodes])

  const updateTextNode = (
    index: number,
    update: (
      node: Extract<LearningMaterialInlineNode, { type: 'text' }>
    ) => Extract<LearningMaterialInlineNode, { type: 'text' }>
  ) => {
    onChange(
      editorNodes.map((node, nodeIndex) =>
        nodeIndex === index && node.type === 'text' ? update(node) : node
      )
    )
  }

  const toggleMark = (index: number, mark: InlineMark['type']) => {
    updateTextNode(index, (node) => {
      const marks = node.marks ?? []
      return {
        ...node,
        marks: marks.some((current) => current.type === mark)
          ? marks.filter((current) => current.type !== mark)
          : [...marks, { type: mark }],
      }
    })
  }

  const updateText = (index: number, value: string, selectionStart: number) => {
    const node = editorNodes[index]
    if (!node || node.type !== 'text') return

    const pattern = /\r\n|[\r\n\u0085\u2028\u2029]/u
    const cursorParts = value.slice(0, selectionStart).split(pattern)
    pendingCursor.current =
      value.split(pattern).length > 1
        ? {
            nodeIndex: index + (cursorParts.length - 1) * 2,
            offset: cursorParts.at(-1)?.length ?? 0,
          }
        : null

    const replacement = textValueToNodes(value, node.marks)
    onChange(
      isEmpty
        ? replacement
        : nodes.flatMap((current, nodeIndex) =>
            nodeIndex === index ? replacement : [current]
          )
    )
  }

  const pasteIntoText = (
    event: ClipboardEvent<HTMLTextAreaElement>,
    index: number
  ) => {
    const node = editorNodes[index]
    if (!node || node.type !== 'text') return
    const html = event.clipboardData.getData('text/html')
    const plainText = event.clipboardData.getData('text/plain')
    if (!html && !plainText) return
    event.preventDefault()
    const parsed = parseLearningMaterialClipboard(html, plainText)
    if (parsed.lostFormatting)
      toast.info(
        'Some pasted formatting was removed. Text and supported formatting were kept.'
      )
    if (parsed.nodes.length === 0) return

    const textarea = event.currentTarget
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const mergeMarks = (
      inherited: TextNode['marks'],
      pasted: TextNode['marks']
    ): TextNode['marks'] => {
      const pastedMarks = pasted ?? []
      const merged = [
        ...(inherited ?? []).filter(
          (mark) => !pastedMarks.some((item) => item.type === mark.type)
        ),
        ...pastedMarks,
      ]
      return merged.length > 0 ? merged : undefined
    }
    const inserted = parsed.nodes.map((part): LearningMaterialInlineNode => {
      if (part.type !== 'text') return part
      const marks = mergeMarks(node.marks, part.marks)
      return { ...part, ...(marks ? { marks } : {}) }
    })
    const before = node.text.slice(0, start)
    const after = node.text.slice(end)
    const replacement: LearningMaterialInlineNode[] = []
    if (before) replacement.push({ ...node, text: before })
    const insertedStart = replacement.length
    replacement.push(...inserted)
    const cursorIndex = index + insertedStart + inserted.length - 1
    const lastIndex = replacement.length - 1
    const last = replacement[lastIndex]
    const cursorOffset = last?.type === 'text' ? last.text.length : 0
    const sameFormatting =
      last?.type === 'text' &&
      JSON.stringify(last.marks ?? []) === JSON.stringify(node.marks ?? [])
    if (after && sameFormatting && last?.type === 'text')
      replacement[lastIndex] = { ...last, text: last.text + after }
    else if (after) replacement.push({ ...node, text: after })

    if (last?.type === 'hardBreak') {
      if (!after) replacement.push({ ...node, text: '' })
      pendingCursor.current = {
        nodeIndex: index + replacement.length - 1,
        offset: 0,
      }
    } else {
      pendingCursor.current = { nodeIndex: cursorIndex, offset: cursorOffset }
    }
    onChange([
      ...editorNodes.slice(0, index),
      ...replacement,
      ...editorNodes.slice(index + 1),
    ])
  }

  return (
    <div className='space-y-3'>
      {editorNodes.map((node, index) =>
        node.type === 'hardBreak' ? (
          <div
            key={`break-${index}`}
            className='flex items-center justify-between rounded-md border px-3 py-2 text-sm'
          >
            <span>Line break</span>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              aria-label={`Remove line break ${index + 1}`}
              onClick={() => onChange(nodes.filter((_, i) => i !== index))}
            >
              Remove
            </Button>
          </div>
        ) : (
          <fieldset
            key={`text-${index}`}
            className='space-y-2 rounded-md border p-3'
          >
            <legend className='px-1 text-sm font-medium'>
              Text segment {index + 1}
            </legend>
            <Textarea
              ref={(textarea) => {
                if (textarea) textAreaRefs.current.set(index, textarea)
                else textAreaRefs.current.delete(index)
              }}
              aria-label={`Text segment ${index + 1}`}
              rows={2}
              value={node.text}
              onPaste={(event) => pasteIntoText(event, index)}
              onChange={(event) =>
                updateText(
                  index,
                  event.target.value,
                  event.currentTarget.selectionStart
                )
              }
            />
            <div className='flex flex-wrap gap-2'>
              {(['bold', 'italic', 'underline'] as const).map((mark) => {
                const active =
                  node.marks?.some((item) => item.type === mark) ?? false
                return (
                  <Button
                    key={mark}
                    type='button'
                    size='sm'
                    variant={active ? 'secondary' : 'outline'}
                    aria-pressed={active}
                    onClick={() => toggleMark(index, mark)}
                  >
                    {mark[0]?.toUpperCase()}
                    {mark.slice(1)}
                  </Button>
                )
              })}
            </div>
            <label className='block space-y-1 text-sm'>
              Link URL
              <Input
                type='url'
                value={
                  node.marks?.find((mark) => mark.type === 'link')?.href ?? ''
                }
                onChange={(event) => {
                  const withoutLink = (node.marks ?? []).filter(
                    (mark) => mark.type !== 'link'
                  )
                  const href = event.target.value.trim()
                  const nextMarks = href
                    ? [...withoutLink, { type: 'link' as const, href }]
                    : withoutLink
                  updateTextNode(index, (current) => ({
                    ...current,
                    marks: nextMarks,
                  }))
                }}
              />
            </label>
          </fieldset>
        )
      )}
      <Button
        type='button'
        size='sm'
        variant='outline'
        onClick={() => onChange([...nodes, { type: 'text', text: '' }])}
      >
        Add text segment
      </Button>
    </div>
  )
}
