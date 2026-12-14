import {
  type GapLearningDocument,
  type LearningDocument,
  gapPromptParagraphs,
} from './learning-content.schema'
import { GAP_PLACEHOLDER } from './learning-gap-prompt'

export const emptyDocument = () => ({
  schemaVersion: 1 as const,
  type: 'doc' as const,
  content: [],
})

export function createEmptyOption() {
  return { optionId: crypto.randomUUID(), label: emptyDocument() }
}

export function createEmptyOptions() {
  return [createEmptyOption(), createEmptyOption()]
}

export function documentFromText(value: string) {
  return {
    schemaVersion: 1 as const,
    type: 'doc' as const,
    content:
      value.length === 0
        ? []
        : value.split(/\r?\n/u).map((line) => ({
            type: 'paragraph' as const,
            content:
              line.length > 0 ? [{ type: 'text' as const, text: line }] : [],
          })),
  }
}

export function textFromDocument(
  document: LearningDocument | GapLearningDocument
): string {
  return gapPromptParagraphs(document)
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : GAP_PLACEHOLDER))
        .join('')
    )
    .join('\n')
}

export function visibleTextFromDocument(
  document: LearningDocument | GapLearningDocument
): string {
  return gapPromptParagraphs(document)
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : ''))
        .join('')
    )
    .join('\n')
}
