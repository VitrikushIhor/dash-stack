'use client'

import { useRef } from 'react'
import { Button } from '@/shared/ui/core/button'
import type {
  LearningLabelDocument,
  LearningLabelMark,
} from '../../model/learning-content'
import { LearningFormattedLabel } from '../learning-label'
import { parseLearningLabelEditor } from './parse-learning-label-editor'

const markCommands = [
  { type: 'bold', command: 'bold', label: 'Bold' },
  { type: 'italic', command: 'italic', label: 'Italic' },
  { type: 'underline', command: 'underline', label: 'Underline' },
] as const satisfies readonly {
  type: LearningLabelMark['type']
  command: string
  label: string
}[]

export function LearningLabelEditor({
  label,
  ariaLabel,
  onChange,
}: {
  label: LearningLabelDocument
  ariaLabel: string
  onChange: (label: LearningLabelDocument) => void
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  const readEditor = (element: HTMLDivElement) =>
    onChange(parseLearningLabelEditor(element))

  return (
    <div className='min-w-40 flex-1 space-y-1'>
      <div
        role='toolbar'
        aria-label={`Formatting for ${ariaLabel.toLowerCase()}`}
        className='flex gap-1'
      >
        {markCommands.map(({ command, label: commandLabel }) => (
          <Button
            key={command}
            type='button'
            size='sm'
            variant='outline'
            aria-label={`${commandLabel} selected text in ${ariaLabel.toLowerCase()}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const editor = editorRef.current
              if (!editor) return
              applyInlineMark(editor, command)
              readEditor(editor)
            }}
          >
            {commandLabel}
          </Button>
        ))}
      </div>
      <div
        role='textbox'
        aria-label={ariaLabel}
        aria-multiline='false'
        contentEditable
        ref={editorRef}
        suppressContentEditableWarning
        className='border-input bg-background min-h-10 rounded-md border px-3 py-2 text-sm whitespace-pre-wrap'
        onInput={(event) => readEditor(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault()
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData('text/plain')
          event.preventDefault()
          if (!text) return
          insertPlainText(event.currentTarget, text.replace(/\r?\n/gu, ' '))
          readEditor(event.currentTarget)
        }}
        onDrop={(event) => event.preventDefault()}
      >
        <LearningFormattedLabel label={label} />
      </div>
      <p className='text-muted-foreground text-xs'>
        Select text, then apply bold, italic, or underline. Pasted content is
        plain text.
      </p>
    </div>
  )
}

function applyInlineMark(
  editor: HTMLDivElement,
  command: (typeof markCommands)[number]['command']
): void {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return
  const range = selection.getRangeAt(0)
  if (!editor.contains(range.commonAncestorContainer)) return

  const tagName =
    command === 'bold' ? 'strong' : command === 'italic' ? 'em' : 'u'
  const wrapper = document.createElement(tagName)
  wrapper.append(range.extractContents())
  range.insertNode(wrapper)
  selection.removeAllRanges()
  const formattedRange = document.createRange()
  formattedRange.selectNodeContents(wrapper)
  selection.addRange(formattedRange)
}

function insertPlainText(editor: HTMLDivElement, text: string): void {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return
  const range = selection.getRangeAt(0)
  if (!editor.contains(range.commonAncestorContainer)) return

  range.deleteContents()
  const textNode = document.createTextNode(text)
  range.insertNode(textNode)
  range.setStartAfter(textNode)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}
