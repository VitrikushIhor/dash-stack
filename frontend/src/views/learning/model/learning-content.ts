import type {
  LearningDocument,
  LearningDraft,
  LearningGroup,
  LearningQuestion,
} from './learning-content.schema'

export type {
  LearningDraft,
  LearningGroup,
  LearningQuestion,
  LearningPlayerContent,
  LearningResult,
  LearningDocument,
} from './learning-content.schema'

export type LearningGapsQuestion = Extract<LearningQuestion, { kind: 'GAPS' }>
export type LearningMatchingQuestion = Extract<
  LearningQuestion,
  { kind: 'MATCHING' }
>
type GapPromptParagraph = Extract<
  LearningGapsQuestion['prompt']['content'][number],
  { type: 'paragraph' }
>
export type LearningGapPromptNode = GapPromptParagraph['content'][number]
export type LearningGapPromptLocation =
  | { kind: 'paragraph'; blockIndex: number }
  | {
      kind: 'list-item-paragraph'
      blockIndex: number
      listItemIndex: number
      paragraphIndex: number
    }

type LearningGapPromptParagraph = {
  location: LearningGapPromptLocation
  content: LearningGapPromptNode[]
}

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

export function textFromDocument(document: LearningDocument): string {
  return document.content
    .map((paragraph) => paragraph.content.map((node) => node.text).join(''))
    .join('\n')
}

export function textFromGapPrompt(
  prompt: LearningGapsQuestion['prompt']
): string {
  return getGapPromptParagraphs(prompt)
    .map(({ content }) =>
      content
        .flatMap((node) => (node.type === 'text' ? [node.text] : []))
        .join('')
    )
    .join('\n')
}

export function getGapPromptParagraphs(
  prompt: LearningGapsQuestion['prompt']
): LearningGapPromptParagraph[] {
  const paragraphs: LearningGapPromptParagraph[] = []
  prompt.content.forEach((block, blockIndex) => {
    if (block.type === 'paragraph') {
      paragraphs.push({
        location: { kind: 'paragraph', blockIndex },
        content: block.content,
      })
      return
    }
    block.content.forEach((item, listItemIndex) => {
      item.content.forEach((paragraph, paragraphIndex) => {
        paragraphs.push({
          location: {
            kind: 'list-item-paragraph',
            blockIndex,
            listItemIndex,
            paragraphIndex,
          },
          content: paragraph.content,
        })
      })
    })
  })
  return paragraphs
}

export function updateGapPromptParagraph(
  prompt: LearningGapsQuestion['prompt'],
  location: LearningGapPromptLocation,
  update: (content: LearningGapPromptNode[]) => LearningGapPromptNode[]
): LearningGapsQuestion['prompt'] {
  const content = [...prompt.content]
  const block = content[location.blockIndex]
  if (!block) throw new Error('Cannot update a missing gap prompt paragraph.')
  if (location.kind === 'paragraph') {
    if (block.type !== 'paragraph')
      throw new Error('Gap prompt paragraph location does not match its block.')
    content[location.blockIndex] = {
      ...block,
      content: update(block.content),
    }
    return { ...prompt, content }
  }
  if (block.type === 'paragraph')
    throw new Error('Gap prompt list location does not match its block.')
  const listItems = [...block.content]
  const item = listItems[location.listItemIndex]
  const paragraph = item?.content[location.paragraphIndex]
  if (!item || !paragraph)
    throw new Error('Cannot update a missing gap prompt list paragraph.')
  const paragraphs = [...item.content]
  paragraphs[location.paragraphIndex] = {
    ...paragraph,
    content: update(paragraph.content),
  }
  listItems[location.listItemIndex] = { ...item, content: paragraphs }
  content[location.blockIndex] = { ...block, content: listItems }
  return { ...prompt, content }
}

export function removeGapPromptParagraph(
  prompt: LearningGapsQuestion['prompt'],
  location: LearningGapPromptLocation
): LearningGapsQuestion['prompt'] {
  const content = [...prompt.content]
  const block = content[location.blockIndex]
  if (!block) throw new Error('Cannot remove a missing gap prompt paragraph.')
  if (location.kind === 'paragraph') {
    if (block.type !== 'paragraph')
      throw new Error('Gap prompt paragraph location does not match its block.')
    content.splice(location.blockIndex, 1)
    return { ...prompt, content }
  }
  if (block.type === 'paragraph')
    throw new Error('Gap prompt list location does not match its block.')
  const listItems = [...block.content]
  const item = listItems[location.listItemIndex]
  if (!item?.content[location.paragraphIndex])
    throw new Error('Cannot remove a missing gap prompt list paragraph.')
  const paragraphs = item.content.filter(
    (_, index) => index !== location.paragraphIndex
  )
  if (paragraphs.length === 0) listItems.splice(location.listItemIndex, 1)
  else listItems[location.listItemIndex] = { ...item, content: paragraphs }
  if (listItems.length === 0) content.splice(location.blockIndex, 1)
  else content[location.blockIndex] = { ...block, content: listItems }
  return { ...prompt, content }
}

function mapGapPromptNodes(
  prompt: LearningGapsQuestion['prompt'],
  update: (node: LearningGapPromptNode) => LearningGapPromptNode
): LearningGapsQuestion['prompt'] {
  return {
    ...structuredClone(prompt),
    content: prompt.content.map((block) =>
      block.type === 'paragraph'
        ? { ...block, content: block.content.map(update) }
        : {
            ...block,
            content: block.content.map((item) => ({
              ...item,
              content: item.content.map((paragraph) => ({
                ...paragraph,
                content: paragraph.content.map(update),
              })),
            })),
          }
    ),
  }
}

function createEmptyGapsQuestion(): LearningGapsQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: 'GAPS',
    prompt: { ...emptyDocument(), content: [] },
    configuration: { gaps: [] },
    solution: { gaps: [] },
    explanation: emptyDocument(),
  }
}

function createEmptyMatchingQuestion(): LearningMatchingQuestion {
  return {
    questionId: crypto.randomUUID(),
    kind: 'MATCHING',
    prompt: emptyDocument(),
    configuration: { left: [], right: [] },
    solution: { pairs: [] },
    explanation: emptyDocument(),
  }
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
        pairs: question.solution.pairs.map((pair) => {
          const leftId = leftIds.get(pair.leftId)
          const rightId = rightIds.get(pair.rightId)
          if (!leftId || !rightId)
            throw new Error(
              'Cannot duplicate a matching question with unknown element IDs.'
            )
          return { leftId, rightId }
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
    const optionIdsByGapId = new Map<string, Map<string, string>>()
    for (const gap of question.configuration.gaps) {
      if (gap.mode === 'SELECT') {
        optionIdsByGapId.set(
          gap.gapId,
          new Map(
            gap.options.map(
              ({ optionId }) => [optionId, crypto.randomUUID()] as const
            )
          )
        )
      }
    }
    const remapGapId = (gapId: string): string => {
      const mappedId = gapIds.get(gapId)
      if (!mappedId)
        throw new Error('Cannot duplicate a gap question with unknown gap IDs.')
      return mappedId
    }
    const remapOptionId = (gapId: string, optionId: string): string => {
      const mappedId = optionIdsByGapId.get(gapId)?.get(optionId)
      if (!mappedId)
        throw new Error(
          'Cannot duplicate a gap question with unknown option IDs.'
        )
      return mappedId
    }
    const mapNode = (node: LearningGapPromptNode): LearningGapPromptNode =>
      node.type === 'gap'
        ? { ...node, gapId: remapGapId(node.gapId) }
        : structuredClone(node)
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      prompt: mapGapPromptNodes(question.prompt, mapNode),
      configuration: {
        gaps: question.configuration.gaps.map((gap) =>
          gap.mode === 'TEXT'
            ? { ...gap, gapId: remapGapId(gap.gapId) }
            : {
                ...gap,
                gapId: remapGapId(gap.gapId),
                options: gap.options.map((option) => ({
                  ...structuredClone(option),
                  optionId: remapOptionId(gap.gapId, option.optionId),
                })),
              }
        ),
      },
      solution: {
        gaps: question.solution.gaps.map((solution) =>
          solution.mode === 'TEXT'
            ? {
                ...structuredClone(solution),
                gapId: remapGapId(solution.gapId),
              }
            : {
                ...solution,
                gapId: remapGapId(solution.gapId),
                correctOptionId: solution.correctOptionId
                  ? remapOptionId(solution.gapId, solution.correctOptionId)
                  : null,
              }
        ),
      },
    }
  }
  if (question.kind === 'TEXT') {
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
    }
  }
  const options =
    question.kind === 'SINGLE_CHOICE'
      ? question.options
      : question.configuration.options
  const optionIds = new Map(
    options.map((option) => [option.optionId, crypto.randomUUID()] as const)
  )
  const duplicatedOptions = options.map((option) => ({
    ...structuredClone(option),
    optionId: optionIds.get(option.optionId) ?? crypto.randomUUID(),
  }))
  if (question.kind === 'MULTIPLE_CHOICE') {
    return {
      ...structuredClone(question),
      questionId: crypto.randomUUID(),
      configuration: { options: duplicatedOptions },
      solution: {
        correctOptionIds: question.solution.correctOptionIds.flatMap((id) => {
          const mappedId = optionIds.get(id)
          return mappedId ? [mappedId] : []
        }),
      },
    }
  }
  const correctOptionId = question.solution.correctOptionId
  return {
    ...structuredClone(question),
    questionId: crypto.randomUUID(),
    options: duplicatedOptions,
    solution: {
      correctOptionId: correctOptionId
        ? (optionIds.get(correctOptionId) ?? null)
        : null,
    },
  }
}

export function changeQuestionKind(
  question: LearningQuestion,
  kind: LearningQuestion['kind']
): LearningQuestion {
  if (question.kind === kind) return question
  if (kind === 'MATCHING') {
    const prompt =
      question.kind === 'GAPS'
        ? documentFromText(textFromGapPrompt(question.prompt))
        : structuredClone(question.prompt)
    return {
      ...createEmptyMatchingQuestion(),
      questionId: question.questionId,
      prompt,
      explanation: question.explanation,
    }
  }
  if (question.kind === 'MATCHING') {
    return changeQuestionKind(
      {
        questionId: question.questionId,
        kind: 'TEXT',
        prompt: question.prompt,
        configuration: {},
        solution: { acceptedAnswers: [''] },
        explanation: question.explanation,
      },
      kind
    )
  }
  if (kind === 'GAPS') {
    const prompt =
      question.kind === 'GAPS'
        ? structuredClone(question.prompt)
        : {
            ...emptyDocument(),
            content: question.prompt.content.map((paragraph) => ({
              type: 'paragraph' as const,
              content: paragraph.content.map((node) => structuredClone(node)),
            })),
          }
    return {
      ...createEmptyGapsQuestion(),
      questionId: question.questionId,
      prompt,
      explanation: question.explanation,
    }
  }
  if (question.kind === 'GAPS') {
    const prompt = {
      ...emptyDocument(),
      content: getGapPromptParagraphs(question.prompt).map(({ content }) => ({
        type: 'paragraph' as const,
        content: content.flatMap((node) =>
          node.type === 'text' ? [node] : []
        ),
      })),
    }
    const plainQuestion = {
      ...question,
      prompt,
      kind: 'TEXT' as const,
      configuration: {} as const,
      solution: { acceptedAnswers: [''] },
    }
    return changeQuestionKind(plainQuestion, kind)
  }
  if (question.kind === 'TEXT' && kind !== 'TEXT') {
    const options = [
      { optionId: crypto.randomUUID(), label: emptyDocument() },
      { optionId: crypto.randomUUID(), label: emptyDocument() },
    ]
    return kind === 'SINGLE_CHOICE'
      ? {
          questionId: question.questionId,
          kind,
          prompt: question.prompt,
          options,
          solution: { correctOptionId: null },
          explanation: question.explanation,
        }
      : {
          questionId: question.questionId,
          kind,
          prompt: question.prompt,
          configuration: { options },
          solution: { correctOptionIds: [] },
          explanation: question.explanation,
        }
  }
  if (question.kind !== 'TEXT' && kind === 'TEXT') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      configuration: {},
      solution: { acceptedAnswers: [''] },
      explanation: question.explanation,
    }
  }
  if (question.kind === 'SINGLE_CHOICE' && kind === 'MULTIPLE_CHOICE') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      configuration: { options: question.options },
      solution: {
        correctOptionIds: question.solution.correctOptionId
          ? [question.solution.correctOptionId]
          : [],
      },
      explanation: question.explanation,
    }
  }
  if (question.kind === 'MULTIPLE_CHOICE' && kind === 'SINGLE_CHOICE') {
    return {
      questionId: question.questionId,
      kind,
      prompt: question.prompt,
      options: question.configuration.options,
      solution: {
        correctOptionId:
          question.configuration.options.find((option) =>
            question.solution.correctOptionIds.includes(option.optionId)
          )?.optionId ?? null,
      },
      explanation: question.explanation,
    }
  }
  return question
}

export function duplicateGroup(group: LearningGroup): LearningGroup {
  return {
    ...structuredClone(group),
    groupId: crypto.randomUUID(),
    questions: group.questions.map(duplicateQuestion),
  }
}
