'use client'

import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import type { LearningMaterialInlineNode } from '../model/learning-topic-content.schema'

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
  const updateTextNode = (
    index: number,
    update: (
      node: Extract<LearningMaterialInlineNode, { type: 'text' }>
    ) => Extract<LearningMaterialInlineNode, { type: 'text' }>
  ) => {
    onChange(
      nodes.map((node, nodeIndex) =>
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

  const updateText = (index: number, value: string) => {
    const node = nodes[index]
    if (!node || node.type !== 'text') return

    const replacement = textValueToNodes(value, node.marks)
    onChange(
      nodes.flatMap((current, nodeIndex) =>
        nodeIndex === index ? replacement : [current]
      )
    )
  }

  return (
    <div className='space-y-3'>
      {nodes.length === 0 ? (
        <Textarea
          aria-label='Text segment 1'
          rows={2}
          value=''
          onChange={(event) => onChange(textValueToNodes(event.target.value))}
        />
      ) : (
        nodes.map((node, index) =>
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
                aria-label={`Text segment ${index + 1}`}
                rows={2}
                value={node.text}
                onChange={(event) => updateText(index, event.target.value)}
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
