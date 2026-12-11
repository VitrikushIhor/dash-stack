import { describe, expect, it } from 'vitest'
import {
  type LearningDocument,
  createEmptyDraft,
  createEmptyGapsQuestion,
} from './learning-content'
import { learningDraftSchema } from './learning-content.schema'
import {
  LEARNING_DOCUMENT_LIMITS,
  QUESTION_KIND,
} from './learning-question-constants'

// A paragraph holding one text node adds two nodes; the document root adds one.
const NODES_PER_TEXT_PARAGRAPH = 2
const ROOT_NODE_COUNT = 1
// A list item adds itself, its paragraph and the paragraph's text node.
const NODES_PER_LIST_ITEM = 3

function draftWithOptionLabel(label: LearningDocument) {
  const draft = createEmptyDraft()
  const group = draft.groups[0]!
  const question = group.questions[0]
  if (question?.kind !== QUESTION_KIND.SINGLE_CHOICE)
    throw new Error('Expected a single-choice question')
  const [first, ...rest] = question.options
  return {
    ...draft,
    groups: [
      {
        ...group,
        questions: [{ ...question, options: [{ ...first!, label }, ...rest] }],
      },
    ],
  }
}

function textParagraph(text: string) {
  return {
    type: 'paragraph' as const,
    content: [{ type: 'text' as const, text }],
  }
}

function labelWithText(text: string): LearningDocument {
  return { schemaVersion: 1, type: 'doc', content: [textParagraph(text)] }
}

function labelWithNodeCount(nodeCount: number): LearningDocument {
  const textParagraphs = Math.floor(
    (nodeCount - ROOT_NODE_COUNT) / NODES_PER_TEXT_PARAGRAPH
  )
  const emptyParagraphs =
    nodeCount - ROOT_NODE_COUNT - textParagraphs * NODES_PER_TEXT_PARAGRAPH
  return {
    schemaVersion: 1,
    type: 'doc',
    content: [
      ...Array.from({ length: textParagraphs }, () => textParagraph('a')),
      ...Array.from({ length: emptyParagraphs }, () => ({
        type: 'paragraph' as const,
        content: [],
      })),
    ],
  }
}

function isValidDraft(draft: unknown): boolean {
  return learningDraftSchema.safeParse(draft).success
}

describe('Learning document limits', () => {
  it('should_accept_a_label_exactly_at_the_serialized_byte_limit', () => {
    const emptyLabelBytes = JSON.stringify(labelWithText('')).length
    const text = 'a'.repeat(
      LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES - emptyLabelBytes
    )

    expect(isValidDraft(draftWithOptionLabel(labelWithText(text)))).toBe(true)
    expect(isValidDraft(draftWithOptionLabel(labelWithText(`${text}a`)))).toBe(
      false
    )
  })

  it('should_count_multibyte_characters_by_their_utf8_size', () => {
    const emptyLabelBytes = JSON.stringify(labelWithText('')).length
    const twoByteCharacter = 'é'
    const text = twoByteCharacter.repeat(
      Math.ceil(
        (LEARNING_DOCUMENT_LIMITS.MAX_SERIALIZED_SIZE_BYTES - emptyLabelBytes) /
          new TextEncoder().encode(twoByteCharacter).byteLength
      ) + 1
    )

    expect(isValidDraft(draftWithOptionLabel(labelWithText(text)))).toBe(false)
  })

  it('should_accept_a_label_exactly_at_the_node_limit', () => {
    const { MAX_NODES } = LEARNING_DOCUMENT_LIMITS

    expect(
      isValidDraft(draftWithOptionLabel(labelWithNodeCount(MAX_NODES)))
    ).toBe(true)
    expect(
      isValidDraft(draftWithOptionLabel(labelWithNodeCount(MAX_NODES + 1)))
    ).toBe(false)
  })

  it('should_count_list_and_list_item_nodes_in_gap_prompts', () => {
    const question = createEmptyGapsQuestion()
    if (question.kind !== QUESTION_KIND.GAPS)
      throw new Error('Expected a gaps question')
    const listItems = Math.ceil(
      LEARNING_DOCUMENT_LIMITS.MAX_NODES / NODES_PER_LIST_ITEM
    )
    const prompt = {
      ...question.prompt,
      content: [
        ...question.prompt.content,
        {
          type: 'bulletList' as const,
          content: Array.from({ length: listItems }, () => ({
            type: 'listItem' as const,
            content: [textParagraph('a')],
          })),
        },
      ],
    }
    const draft = createEmptyDraft()
    const group = draft.groups[0]!
    const draftWithPrompt = (gapPrompt: typeof prompt) => ({
      ...draft,
      groups: [{ ...group, questions: [{ ...question, prompt: gapPrompt }] }],
    })

    expect(isValidDraft(draftWithPrompt(question.prompt))).toBe(true)
    expect(isValidDraft(draftWithPrompt(prompt))).toBe(false)
  })
})
