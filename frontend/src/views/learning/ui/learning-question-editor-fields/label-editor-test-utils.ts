import { fireEvent, screen } from '@testing-library/react'

export function applyBoldToLeadingText(
  editorName: string,
  selectedText: string
): void {
  const editor = screen.getByRole('textbox', { name: editorName })
  const textNode = editor.firstChild
  if (!textNode) throw new Error(`Expected editable text in ${editorName}`)

  const range = document.createRange()
  range.setStart(textNode, 0)
  range.setEnd(textNode, selectedText.length)
  const selection = window.getSelection()
  if (!selection) throw new Error('Expected a browser text selection')
  selection.removeAllRanges()
  selection.addRange(range)

  fireEvent.click(
    screen.getByRole('button', {
      name: `Bold selected text in ${editorName.toLowerCase()}`,
    })
  )
}
