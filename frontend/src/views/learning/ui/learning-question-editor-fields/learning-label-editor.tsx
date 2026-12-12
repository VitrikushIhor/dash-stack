'use client'

import { useRef, useState } from 'react'
import { Button } from '@/shared/ui/core/button'
import type { LearningDocument } from '../../model/learning-content'
import {
  INLINE_MARK_LABEL,
  INLINE_MARK_ORDER,
  INLINE_MARK_TAG,
  type InlineMarkType,
} from '../inline-mark-tags'
import { LearningFormattedLabel } from '../learning-formatted-label'
import { parseLearningLabelEditor } from './parse-learning-label-editor'

const LINE_BREAK_PATTERN = /\r?\n/gu
const PLAIN_TEXT_MIME_TYPE = 'text/plain'
const LINE_BREAK_INPUT_TYPES: ReadonlySet<string> = new Set([
  'insertParagraph',
  'insertLineBreak',
])

export function LearningLabelEditor({
  label,
  ariaLabel,
  onChange,
}: {
  label: LearningDocument
  ariaLabel: string
  onChange: (label: LearningDocument) => void
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  // The editor DOM is owned by the browser after mount; React renders it once.
  const [initialLabel] = useState(label)
  const readEditor = (element: HTMLDivElement) =>
    onChange(parseLearningLabelEditor(element))
  const lowerCaseLabel = ariaLabel.toLowerCase()

  return (
    <div className='min-w-40 flex-1 space-y-1'>
      <div
        role='toolbar'
        aria-label={`Formatting for ${lowerCaseLabel}`}
        className='flex gap-1'
      >
        {INLINE_MARK_ORDER.map((mark) => (
          <Button
            key={mark}
            type='button'
            size='sm'
            variant='outline'
            aria-label={`${INLINE_MARK_LABEL[mark]} selected text in ${lowerCaseLabel}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const editor = editorRef.current
              if (!editor) return
              applyInlineMark(editor, mark)
              readEditor(editor)
            }}
          >
            {INLINE_MARK_LABEL[mark]}
          </Button>
        ))}
      </div>
      {/* Native inputs cannot hold inline marks, so this is a contentEditable textbox. */}
      <div // NOSONAR
        role='textbox'
        tabIndex={0}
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
        onBeforeInput={(event) => {
          if (LINE_BREAK_INPUT_TYPES.has(event.nativeEvent.inputType))
            event.preventDefault()
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData(PLAIN_TEXT_MIME_TYPE)
          event.preventDefault()
          if (!text) return
          insertPlainText(
            event.currentTarget,
            text.replace(LINE_BREAK_PATTERN, ' ')
          )
          readEditor(event.currentTarget)
        }}
        onDrop={(event) => event.preventDefault()}
      >
        <LearningFormattedLabel label={initialLabel} />
      </div>
      <p className='text-muted-foreground text-xs'>
        Select text, then apply bold, italic, or underline. Pasted content is
        plain text.
      </p>
    </div>
  )
}

function editorSelectionRange(editor: HTMLDivElement) {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  return editor.contains(range.commonAncestorContainer)
    ? { selection, range }
    : null
}

function applyInlineMark(editor: HTMLDivElement, mark: InlineMarkType): void {
  const selected = editorSelectionRange(editor)
  if (!selected || selected.range.collapsed) return
  const { selection, range } = selected

  const wrapper = document.createElement(INLINE_MARK_TAG[mark])
  wrapper.append(range.extractContents())
  range.insertNode(wrapper)
  selection.removeAllRanges()
  const formattedRange = document.createRange()
  formattedRange.selectNodeContents(wrapper)
  selection.addRange(formattedRange)
}

function insertPlainText(editor: HTMLDivElement, text: string): void {
  const selected = editorSelectionRange(editor)
  if (!selected) return
  const { selection, range } = selected

  range.deleteContents()
  const textNode = document.createTextNode(text)
  range.insertNode(textNode)
  range.setStartAfter(textNode)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}
