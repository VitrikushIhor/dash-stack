import type {
  GapLearningDocument,
  GapPromptParagraph,
  LearningDocument,
  LearningDraft,
  LearningGroup,
  LearningLabelDocument,
  LearningQuestion,
} from './learning-content.schema'

type GapPromptInlineNode = GapPromptParagraph['content'][number]

export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
  LearningLabelDocument,
  LearningLabelMark,
  GapLearningDocument,
  GapPromptParagraph,
} from './learning-content.schema'
export type { LearningAnswerValue } from './learning-text-answer'

const emptyDocument = () => ({
  schemaVersion: 1 as const,
  type: 'doc' as const,
  content: [],
})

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
  document: LearningDocument | LearningLabelDocument | GapLearningDocument
): string {
  return gapPromptParagraphs(document)
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : '[Gap]'))
        .join('')
    )
    .join('\n')
}

export function visibleTextFromDocument(
  document: LearningDocument | LearningLabelDocument | GapLearningDocument
): string {
  return gapPromptParagraphs(document)
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : ''))
        .join('')
    )
    .join('\n')
}

export function gapIdsFromDocument(document: GapLearningDocument): string[] {
  return gapPromptParagraphs(document).flatMap((paragraph) =>
    paragraph.content.flatMap((node) =>
      node.type === 'gap' ? [node.gapId] : []
    )
  )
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
                `${paragraphIndex === 0 ? (block.type === 'bulletList' ? '- ' : `${index + 1}. `) : '  '}${renderGapParagraph(paragraph, gapNumbers)}`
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
        : `[Gap ${gapNumbers.get(node.gapId) ?? ''}]`
    )
    .join('')
}

function gapPromptParagraphs(
  document: GapLearningDocument | LearningDocument | LearningLabelDocument
) {
  return document.content.flatMap((block) =>
    block.type === 'paragraph'
      ? [block]
      : block.content.flatMap((item) => item.content)
  )
}

export function parseGapPrompt(
  value: string,
  previous: GapLearningDocument,
  addedGapId?: string
): GapLearningDocument {
  const existingGapIds = gapIdsFromDocument(previous)
  const gapIdsByNumber = new Map(
    existingGapIds.map((id, index) => [index + 1, id])
  )
  if (addedGapId) gapIdsByNumber.set(existingGapIds.length + 1, addedGapId)
  const lines = value.length === 0 ? [] : value.split(/\r?\n/u)
  const content: GapLearningDocument['content'][number][] = []
  for (const line of lines) {
    const listMarker = /^(?:- |(\d+)\. )/u.exec(line)
    const previousBlock = content[content.length - 1]
    if (
      line.startsWith('  ') &&
      previousBlock &&
      previousBlock.type !== 'paragraph'
    ) {
      const lastItem = previousBlock.content[previousBlock.content.length - 1]
      if (lastItem) {
        content[content.length - 1] = {
          ...previousBlock,
          content: [
            ...previousBlock.content.slice(0, -1),
            {
              ...lastItem,
              content: [
                ...lastItem.content,
                {
                  type: 'paragraph',
                  content: parseGapPromptLine(line.slice(2), gapIdsByNumber),
                },
              ],
            },
          ],
        }
        continue
      }
    }
    if (!listMarker) {
      content.push({
        type: 'paragraph',
        content: parseGapPromptLine(line, gapIdsByNumber),
      })
      continue
    }
    const type = line.startsWith('- ') ? 'bulletList' : 'orderedList'
    const text = line.slice(listMarker[0].length)
    const item = {
      type: 'listItem' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: parseGapPromptLine(text, gapIdsByNumber),
        },
      ],
    }
    const currentBlock = content[content.length - 1]
    if (currentBlock?.type === type) {
      content[content.length - 1] = {
        ...currentBlock,
        content: [...currentBlock.content, item],
      }
    } else {
      content.push({ type, content: [item] })
    }
  }
  return { schemaVersion: 1, type: 'doc', content }
}

function parseGapPromptLine(
  line: string,
  gapIdsByNumber: ReadonlyMap<number, string>
): GapPromptInlineNode[] {
  const nodes: GapPromptInlineNode[] = []
  const markerPattern = /\[Gap (\d+)\]/gu
  let lastIndex = 0
  for (const match of line.matchAll(markerPattern)) {
    const index = match.index
    const marker = match[0]
    const gapId = gapIdsByNumber.get(Number(match[1]))
    if (gapId === undefined) continue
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
            paragraphIndex === 0
              ? block.type === 'bulletList'
                ? '- '
                : `${itemIndex + 1}. `
              : '  '
          )
        )
      )
    }),
  }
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

export function insertGapPlaceholder(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  gapNumber: number
): { readonly value: string; readonly cursor: number } {
  const marker = `[Gap ${gapNumber}]`
  const next = `${value.slice(0, selectionStart)}${marker}${value.slice(selectionEnd)}`
  return { value: next, cursor: selectionStart + marker.length }
}

export function createEmptyQuestion(): LearningQuestion {
  const firstOptionId = crypto.randomUUID()
  return {
    questionId: crypto.randomUUID(),
    kind: 'SINGLE_CHOICE',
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
  { kind: 'TEXT' }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: 'TEXT',
    prompt: emptyDocument(),
    configuration: {},
    solution: { acceptedAnswers: [''] },
    explanation: emptyDocument(),
  }
}

export function createEmptyMultipleChoiceQuestion(): LearningQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: 'MULTIPLE_CHOICE',
    prompt: emptyDocument(),
    configuration: {
      options: [
        { optionId: crypto.randomUUID(), label: emptyDocument() },
        { optionId: crypto.randomUUID(), label: emptyDocument() },
      ],
    },
    solution: { correctOptionIds: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyGapsQuestion(): Extract<
  LearningQuestion,
  { kind: 'GAPS' }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: 'GAPS',
    prompt: emptyDocument(),
    configuration: { gaps: [] },
    solution: { gaps: [] },
    explanation: emptyDocument(),
  }
}

export function createEmptyMatchingQuestion(): Extract<
  LearningQuestion,
  { kind: 'MATCHING' }
> {
  return {
    questionId: crypto.randomUUID(),
    kind: 'MATCHING',
    prompt: emptyDocument(),
    configuration: {
      left: [
        { elementId: crypto.randomUUID(), label: emptyDocument() },
        { elementId: crypto.randomUUID(), label: emptyDocument() },
      ],
      right: [
        { elementId: crypto.randomUUID(), label: emptyDocument() },
        { elementId: crypto.randomUUID(), label: emptyDocument() },
      ],
    },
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
  if (question.kind === 'TEXT') {
    return { ...structuredClone(question), questionId: crypto.randomUUID() }
  }
  if (question.kind === 'MULTIPLE_CHOICE') {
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
  if (question.kind === 'GAPS') {
    const gapIds = new Map(
      question.configuration.gaps.map(
        ({ gapId }) => [gapId, crypto.randomUUID()] as const
      )
    )
    const optionIds = new Map(
      question.configuration.gaps.flatMap((gap) =>
        gap.mode === 'SELECT'
          ? gap.options.map(
              ({ optionId }) =>
                [`${gap.gapId}\u0000${optionId}`, crypto.randomUUID()] as const
            )
          : []
      )
    )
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
        gaps: question.configuration.gaps.map((gap) => {
          const gapId = gapIds.get(gap.gapId) ?? crypto.randomUUID()
          return gap.mode === 'TEXT'
            ? { ...structuredClone(gap), gapId }
            : {
                ...structuredClone(gap),
                gapId,
                options: gap.options.map((option) => ({
                  ...structuredClone(option),
                  optionId:
                    optionIds.get(`${gap.gapId}\u0000${option.optionId}`) ??
                    crypto.randomUUID(),
                })),
              }
        }),
      },
      solution: {
        gaps: question.solution.gaps.map((solution) => {
          const gapId = gapIds.get(solution.gapId) ?? crypto.randomUUID()
          return solution.mode === 'TEXT'
            ? { ...structuredClone(solution), gapId }
            : {
                ...structuredClone(solution),
                gapId,
                correctOptionId:
                  solution.correctOptionId === null
                    ? null
                    : (optionIds.get(
                        `${solution.gapId}\u0000${solution.correctOptionId}`
                      ) ?? null),
              }
        }),
      },
    }
  }
  if (question.kind === 'MATCHING') {
    const leftIds = new Map(
      question.configuration.left.map(
        ({ elementId }) => [elementId, crypto.randomUUID()] as const
      )
    )
    const rightIds = new Map(
      question.configuration.right.map(
        ({ elementId }) => [elementId, crypto.randomUUID()] as const
      )
    )
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      configuration: {
        left: question.configuration.left.map((element) => ({
          ...structuredClone(element),
          elementId: leftIds.get(element.elementId) ?? crypto.randomUUID(),
        })),
        right: question.configuration.right.map((element) => ({
          ...structuredClone(element),
          elementId: rightIds.get(element.elementId) ?? crypto.randomUUID(),
        })),
      },
      solution: {
        pairs: question.solution.pairs.flatMap((pair) => {
          const leftId = leftIds.get(pair.leftId)
          const rightId = rightIds.get(pair.rightId)
          return leftId && rightId ? [{ leftId, rightId }] : []
        }),
      },
    }
  }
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
