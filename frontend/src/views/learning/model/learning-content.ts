import {
  type GapLearningDocument,
  type GapPromptParagraph,
  type LearningDocument,
  type LearningDraft,
  type LearningGroup,
  type LearningQuestion,
  gapIdsFromDocument,
  gapPromptParagraphs,
} from './learning-content.schema'
import { GAP_MODE, QUESTION_KIND } from './learning-question-constants'

type GapPromptInlineNode = GapPromptParagraph['content'][number]

export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
  LearningInlineMark,
  LearningTextNode,
  GapPromptParagraph,
} from './learning-content.schema'
export { gapIdsFromDocument } from './learning-content.schema'
export type { LearningAnswerValue } from './learning-text-answer'

const GAP_PLACEHOLDER = '[Gap]'
const GAP_MARKER_PATTERN = /\[Gap (\d+)\]/gu
const BULLET_MARKER = '- '
const LIST_MARKER_PATTERN = /^(?:- |(\d+)\. )/u
const LIST_CONTINUATION_INDENT = '  '

function gapMarker(gapNumber: number | string): string {
  return `[Gap ${gapNumber}]`
}

const emptyDocument = () => ({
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

export function renderGapPrompt(document: GapLearningDocument): string {
  const gapNumbers = new Map(
    gapIdsFromDocument(document).map((id, index) => [id, index + 1])
  )
  return document.content
    .flatMap((block) =>
      block.type === 'paragraph'
        ? [renderGapParagraph(block, gapNumbers)]
        : block.content.flatMap((item, index) =>
            item.content.map(
              (paragraph, paragraphIndex) =>
                `${listParagraphPrefix(block.type, index, paragraphIndex)}${renderGapParagraph(paragraph, gapNumbers)}`
            )
          )
    )
    .join('\n')
}

function renderGapParagraph(
  paragraph: GapPromptParagraph,
  gapNumbers: ReadonlyMap<string, number>
): string {
  return paragraph.content
    .map((node) =>
      node.type === 'text'
        ? node.text
        : gapMarker(gapNumbers.get(node.gapId) ?? '')
    )
    .join('')
}

type GapPromptBlock = GapLearningDocument['content'][number]
type GapPromptList = Exclude<GapPromptBlock, { type: 'paragraph' }>

export function parseGapPrompt(
  value: string,
  previous: GapLearningDocument,
  addedGapId?: string
): GapLearningDocument {
  const existingGapIds = gapIdsFromDocument(previous)
  // Each marker number claims its gap once; a repeated marker stays text.
  const unclaimedGapIds = new Map(
    existingGapIds.map((id, index) => [index + 1, id])
  )
  if (addedGapId) unclaimedGapIds.set(existingGapIds.length + 1, addedGapId)
  const lines = value.length === 0 ? [] : value.split(/\r?\n/u)
  const content = lines.reduce<GapPromptBlock[]>(
    (blocks, line) => appendPromptLine(blocks, line, unclaimedGapIds),
    []
  )
  return { schemaVersion: 1, type: 'doc', content }
}

function appendPromptLine(
  blocks: GapPromptBlock[],
  line: string,
  unclaimedGapIds: Map<number, string>
): GapPromptBlock[] {
  const parse = (text: string) => ({
    type: 'paragraph' as const,
    content: parseGapPromptLine(text, unclaimedGapIds),
  })
  const previousBlock = blocks.at(-1)
  const isContinuation =
    line.startsWith(LIST_CONTINUATION_INDENT) &&
    previousBlock !== undefined &&
    previousBlock.type !== 'paragraph' &&
    previousBlock.content.length > 0
  if (isContinuation)
    return [
      ...blocks.slice(0, -1),
      appendToLastItem(
        previousBlock,
        parse(line.slice(LIST_CONTINUATION_INDENT.length))
      ),
    ]
  const listMarker = LIST_MARKER_PATTERN.exec(line)
  if (!listMarker) return [...blocks, parse(line)]
  const type = line.startsWith(BULLET_MARKER) ? 'bulletList' : 'orderedList'
  const item = {
    type: 'listItem' as const,
    content: [parse(line.slice(listMarker[0].length))],
  }
  if (previousBlock?.type === type)
    return [
      ...blocks.slice(0, -1),
      { ...previousBlock, content: [...previousBlock.content, item] },
    ]
  return [...blocks, { type, content: [item] }]
}

function appendToLastItem(
  list: GapPromptList,
  paragraph: GapPromptParagraph
): GapPromptList {
  const lastItem = list.content.at(-1)
  if (!lastItem) return list
  return {
    ...list,
    content: [
      ...list.content.slice(0, -1),
      { ...lastItem, content: [...lastItem.content, paragraph] },
    ],
  }
}

function parseGapPromptLine(
  line: string,
  unclaimedGapIds: Map<number, string>
): GapPromptInlineNode[] {
  const nodes: GapPromptInlineNode[] = []
  let lastIndex = 0
  for (const match of line.matchAll(GAP_MARKER_PATTERN)) {
    const index = match.index
    const marker = match[0]
    const gapNumber = Number(match[1])
    const gapId = unclaimedGapIds.get(gapNumber)
    if (gapId === undefined) continue
    unclaimedGapIds.delete(gapNumber)
    if (index > lastIndex)
      nodes.push({ type: 'text', text: line.slice(lastIndex, index) })
    nodes.push({ type: 'gap', gapId })
    lastIndex = index + marker.length
  }
  if (lastIndex < line.length)
    nodes.push({ type: 'text', text: line.slice(lastIndex) })
  return nodes
}

export function stripGapNodes(document: GapLearningDocument): LearningDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: document.content.flatMap((block) => {
      if (block.type === 'paragraph') return [stripGapParagraph(block)]
      return block.content.flatMap((item, itemIndex) =>
        item.content.map((paragraph, paragraphIndex) =>
          stripGapParagraph(
            paragraph,
            listParagraphPrefix(block.type, itemIndex, paragraphIndex)
          )
        )
      )
    }),
  }
}

function listParagraphPrefix(
  listType: GapPromptList['type'],
  itemIndex: number,
  paragraphIndex: number
): string {
  if (paragraphIndex > 0) return LIST_CONTINUATION_INDENT
  return listType === 'bulletList' ? BULLET_MARKER : `${itemIndex + 1}. `
}

function stripGapParagraph(
  paragraph: GapPromptParagraph,
  prefix = ''
): LearningDocument['content'][number] {
  const content = paragraph.content.flatMap((node) =>
    node.type === 'text' ? [{ type: 'text' as const, text: node.text }] : []
  )
  const firstNode = content[0]
  if (prefix) {
    if (firstNode)
      content[0] = { ...firstNode, text: `${prefix}${firstNode.text}` }
    else content.push({ type: 'text', text: prefix })
  }
  return {
    type: 'paragraph',
    content,
  }
}

type TextEdit = {
  readonly start: number
  readonly previousEnd: number
  readonly inserted: string
}

function commonPrefixLength(a: string, b: string, limit: number): number {
  let length = 0
  while (length < limit && a[length] === b[length]) length += 1
  return length
}

function commonSuffixLength(a: string, b: string, limit: number): number {
  let length = 0
  while (
    length < limit &&
    a[a.length - 1 - length] === b[b.length - 1 - length]
  )
    length += 1
  return length
}

/**
 * Finds the replaced range. The caret position after the edit disambiguates
 * repeated characters, e.g. typing `[` right before `[Gap 1]`.
 */
function diffEdit(previous: string, next: string, cursor: number): TextEdit {
  const caretSuffix = next.length - cursor
  const caretSuffixMatches =
    caretSuffix >= 0 &&
    caretSuffix <= previous.length &&
    previous.endsWith(next.slice(cursor))
  const shorterLength = Math.min(previous.length, next.length)
  const suffix = caretSuffixMatches
    ? caretSuffix
    : commonSuffixLength(previous, next, shorterLength)
  const start = commonPrefixLength(previous, next, shorterLength - suffix)
  return {
    start,
    previousEnd: previous.length - suffix,
    inserted: next.slice(start, next.length - suffix),
  }
}

/**
 * Treats `[Gap N]` markers as atomic: an edit that changes part of a marker
 * removes the whole marker, so the remaining markers keep their gap settings.
 */
export function applyGapPromptEdit(
  previous: string,
  next: string,
  cursor = next.length
): { readonly value: string; readonly cursor: number } {
  const edit = diffEdit(previous, next, cursor)
  let start = edit.start
  let end = edit.previousEnd
  for (const match of previous.matchAll(GAP_MARKER_PATTERN)) {
    const markerStart = match.index
    const markerEnd = markerStart + match[0].length
    const overlapsMarker =
      edit.start < markerEnd && edit.previousEnd > markerStart
    if (!overlapsMarker) continue
    start = Math.min(start, markerStart)
    end = Math.max(end, markerEnd)
  }
  return {
    value: `${previous.slice(0, start)}${edit.inserted}${previous.slice(end)}`,
    cursor: start + edit.inserted.length,
  }
}

export function insertGapPlaceholder(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  gapNumber: number
): { readonly value: string; readonly cursor: number } {
  const marker = gapMarker(gapNumber)
  const next = `${value.slice(0, selectionStart)}${marker}${value.slice(selectionEnd)}`
  return { value: next, cursor: selectionStart + marker.length }
}

export function createEmptyQuestion(): LearningQuestion {
  const firstOptionId = crypto.randomUUID()
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.SINGLE_CHOICE,
    prompt: emptyDocument(),
    options: [
      { optionId: firstOptionId, label: emptyDocument() },
      { optionId: crypto.randomUUID(), label: emptyDocument() },
    ],
    solution: { correctOptionId: null },
    explanation: emptyDocument(),
  }
}

export function createEmptyTextQuestion(): Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.TEXT }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.TEXT,
    prompt: emptyDocument(),
    configuration: {},
    solution: { acceptedAnswers: [''] },
    explanation: emptyDocument(),
  }
}

export function createEmptyMultipleChoiceQuestion(): LearningQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.MULTIPLE_CHOICE,
    prompt: emptyDocument(),
    configuration: { options: createEmptyOptions() },
    solution: { correctOptionIds: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyGapsQuestion(): Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.GAPS,
    prompt: emptyDocument(),
    configuration: { gaps: [] },
    solution: { gaps: [] },
    explanation: emptyDocument(),
  }
}

type MatchingQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MATCHING }
>

export function createEmptyMatchingElement() {
  return { elementId: crypto.randomUUID(), label: emptyDocument() }
}

export function createEmptyMatchingConfiguration(): MatchingQuestion['configuration'] {
  return {
    left: [createEmptyMatchingElement(), createEmptyMatchingElement()],
    right: [createEmptyMatchingElement(), createEmptyMatchingElement()],
  }
}

export function createEmptyMatchingQuestion(): MatchingQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: QUESTION_KIND.MATCHING,
    prompt: emptyDocument(),
    configuration: createEmptyMatchingConfiguration(),
    solution: { pairs: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyGroup(): LearningGroup {
  return {
    groupId: crypto.randomUUID(),
    title: '',
    instruction: emptyDocument(),
    material: emptyDocument(),
    questions: [createEmptyQuestion()],
  }
}

export function createEmptyDraft(): LearningDraft {
  return {
    schemaVersion: 1,
    title: '',
    description: '',
    groups: [createEmptyGroup()],
  }
}

export function duplicateQuestion(
  question: LearningQuestion
): LearningQuestion {
  if (question.kind === QUESTION_KIND.TEXT) {
    return { ...structuredClone(question), questionId: crypto.randomUUID() }
  }
  if (question.kind === QUESTION_KIND.MULTIPLE_CHOICE) {
    const optionIds = new Map(
      question.configuration.options.map(
        (option) => [option.optionId, crypto.randomUUID()] as const
      )
    )
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      configuration: {
        options: question.configuration.options.map((option) => ({
          ...structuredClone(option),
          optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
        })),
      },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.flatMap((id) => {
          const duplicateId = optionIds.get(id)
          return duplicateId ? [duplicateId] : []
        }),
      },
    }
  }
  if (question.kind === QUESTION_KIND.GAPS)
    return duplicateGapsQuestion(question)
  if (question.kind === QUESTION_KIND.MATCHING)
    return duplicateMatchingQuestion(question)
  const optionIds = new Map(
    question.options.map(
      (option) => [option.optionId, crypto.randomUUID()] as const
    )
  )
  const correctOptionId = question.solution.correctOptionId
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    options: question.options.map((option) => ({
      ...structuredClone(option),
      optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
    })),
    solution: {
      correctOptionId: correctOptionId
        ? (optionIds.get(correctOptionId) ?? null)
        : null,
    },
  }
}

type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type GapDefinition = GapsQuestion['configuration']['gaps'][number]
type GapSolution = GapsQuestion['solution']['gaps'][number]

function gapOptionKey(gapId: string, optionId: string): string {
  return JSON.stringify([gapId, optionId])
}

function duplicateGapsQuestion(question: GapsQuestion): GapsQuestion {
  const gapIds = new Map(
    question.configuration.gaps.map(
      ({ gapId }) => [gapId, crypto.randomUUID()] as const
    )
  )
  const optionIds = new Map(
    question.configuration.gaps.flatMap((gap) =>
      gap.mode === GAP_MODE.SELECT
        ? gap.options.map(
            ({ optionId }) =>
              [gapOptionKey(gap.gapId, optionId), crypto.randomUUID()] as const
          )
        : []
    )
  )
  const newGapId = (gapId: string) => gapIds.get(gapId) ?? crypto.randomUUID()
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    prompt: {
      ...structuredClone(question.prompt),
      content: question.prompt.content.map((block) =>
        block.type === 'paragraph'
          ? remapGapParagraph(block, gapIds)
          : {
              ...block,
              content: block.content.map((item) => ({
                ...item,
                content: item.content.map((paragraph) =>
                  remapGapParagraph(paragraph, gapIds)
                ),
              })),
            }
      ),
    },
    configuration: {
      gaps: question.configuration.gaps.map((gap) =>
        duplicateGapDefinition(gap, newGapId(gap.gapId), optionIds)
      ),
    },
    solution: {
      gaps: question.solution.gaps.map((solution) =>
        duplicateGapSolution(solution, newGapId(solution.gapId), optionIds)
      ),
    },
  }
}

function duplicateGapDefinition(
  gap: GapDefinition,
  gapId: string,
  optionIds: ReadonlyMap<string, string>
): GapDefinition {
  if (gap.mode === GAP_MODE.TEXT) return { ...structuredClone(gap), gapId }
  return {
    ...structuredClone(gap),
    gapId,
    options: gap.options.map((option) => ({
      ...structuredClone(option),
      optionId:
        optionIds.get(gapOptionKey(gap.gapId, option.optionId)) ??
        crypto.randomUUID(),
    })),
  }
}

function duplicateGapSolution(
  solution: GapSolution,
  gapId: string,
  optionIds: ReadonlyMap<string, string>
): GapSolution {
  if (solution.mode === GAP_MODE.TEXT)
    return { ...structuredClone(solution), gapId }
  const { correctOptionId } = solution
  return {
    ...structuredClone(solution),
    gapId,
    correctOptionId:
      correctOptionId === null
        ? null
        : (optionIds.get(gapOptionKey(solution.gapId, correctOptionId)) ??
          null),
  }
}

function duplicateMatchingQuestion(
  question: MatchingQuestion
): MatchingQuestion {
  const newIds = new Map(
    [...question.configuration.left, ...question.configuration.right].map(
      ({ elementId }) => [elementId, crypto.randomUUID()] as const
    )
  )
  const remap = (elements: MatchingQuestion['configuration']['left']) =>
    elements.map((element) => ({
      ...structuredClone(element),
      elementId: newIds.get(element.elementId) ?? crypto.randomUUID(),
    }))
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    configuration: {
      left: remap(question.configuration.left),
      right: remap(question.configuration.right),
    },
    solution: {
      pairs: question.solution.pairs.flatMap((pair) => {
        const leftId = newIds.get(pair.leftId)
        const rightId = newIds.get(pair.rightId)
        return leftId && rightId ? [{ leftId, rightId }] : []
      }),
    },
  }
}

function remapGapParagraph(
  paragraph: GapPromptParagraph,
  gapIds: ReadonlyMap<string, string>
): GapPromptParagraph {
  return {
    ...paragraph,
    content: paragraph.content.map((node) =>
      node.type === 'gap'
        ? { ...node, gapId: gapIds.get(node.gapId) ?? crypto.randomUUID() }
        : node
    ),
  }
}

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
