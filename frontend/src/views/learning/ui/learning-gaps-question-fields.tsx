'use client'

import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  type LearningGapPromptLocation,
  type LearningGapPromptNode,
  type LearningGapsQuestion,
  type LearningQuestion,
  documentFromText,
  getGapPromptParagraphs,
  removeGapPromptParagraph,
  textFromDocument,
  updateGapPromptParagraph,
} from '../model/learning-content'
import { moveLearningItem } from '../model/move-learning-item'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'

export function LearningGapsQuestionFields({
  question,
  onChange,
  requestConfirmation,
}: {
  question: LearningGapsQuestion
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
  requestConfirmation: RequestLearningConfirmation
}) {
  const promptParagraphs = getGapPromptParagraphs(question.prompt)
  const gapNumbers = new Map(
    promptParagraphs
      .flatMap(({ content }) =>
        content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : []))
      )
      .map((gapId, index) => [gapId, index + 1] as const)
  )
  const updatePromptNodes = (
    location: LearningGapPromptLocation,
    update: (nodes: LearningGapPromptNode[]) => LearningGapPromptNode[]
  ) =>
    onChange((current) => {
      if (current.kind !== 'GAPS') return current
      const prompt = updateGapPromptParagraph(current.prompt, location, update)
      return orderQuestionGapsByPrompt({ ...current, prompt })
    })

  const addTextSegment = (location?: LearningGapPromptLocation) =>
    onChange((current) => {
      if (current.kind !== 'GAPS') return current
      const prompt = location
        ? updateGapPromptParagraph(current.prompt, location, (nodes) => [
            ...nodes,
            { type: 'text', text: '' },
          ])
        : {
            ...current.prompt,
            content: [
              ...current.prompt.content,
              {
                type: 'paragraph' as const,
                content: [{ type: 'text' as const, text: '' }],
              },
            ],
          }
      return { ...current, prompt }
    })

  const addGap = (location?: LearningGapPromptLocation) =>
    onChange((current) => {
      if (current.kind !== 'GAPS' || current.configuration.gaps.length >= 20)
        return current
      const gapId = crypto.randomUUID()
      const prompt = location
        ? updateGapPromptParagraph(current.prompt, location, (nodes) => [
            ...nodes,
            { type: 'gap', gapId },
          ])
        : {
            ...current.prompt,
            content: [
              ...current.prompt.content,
              {
                type: 'paragraph' as const,
                content: [{ type: 'gap' as const, gapId }],
              },
            ],
          }
      return orderQuestionGapsByPrompt({
        ...current,
        prompt,
        configuration: {
          gaps: [...current.configuration.gaps, { gapId, mode: 'TEXT' }],
        },
        solution: {
          gaps: [
            ...current.solution.gaps,
            { gapId, mode: 'TEXT', acceptedAnswers: [''] },
          ],
        },
      })
    })

  const updatePromptNode = (
    location: LearningGapPromptLocation,
    nodeIndex: number,
    update: (node: LearningGapPromptNode) => LearningGapPromptNode
  ) =>
    updatePromptNodes(location, (nodes) =>
      nodes.map((node, index) => (index === nodeIndex ? update(node) : node))
    )

  const removePromptNode = (
    paragraphIndex: number,
    location: LearningGapPromptLocation,
    nodeIndex: number
  ) => {
    const node = promptParagraphs[paragraphIndex]?.content[nodeIndex]
    if (!node) return
    const remove = () =>
      onChange((current) => {
        if (current.kind !== 'GAPS') return current
        const currentParagraph = getGapPromptParagraphs(current.prompt)[
          paragraphIndex
        ]
        const currentNode = currentParagraph?.content[nodeIndex]
        if (!currentNode) return current
        const prompt = updateGapPromptParagraph(
          current.prompt,
          location,
          (nodes) => nodes.filter((_, index) => index !== nodeIndex)
        )
        if (currentNode.type === 'text') return { ...current, prompt }
        return {
          ...current,
          prompt,
          configuration: {
            gaps: current.configuration.gaps.filter(
              (gap) => gap.gapId !== currentNode.gapId
            ),
          },
          solution: {
            gaps: current.solution.gaps.filter(
              (gap) => gap.gapId !== currentNode.gapId
            ),
          },
        }
      })
    if (node.type === 'gap' && hasGapAnswerContent(question, [node.gapId])) {
      requestConfirmation({
        action: 'change-question-type',
        title: 'Remove gap and its answers?',
        description:
          'Removing this gap also deletes its options and accepted answers.',
        onConfirm: remove,
      })
      return
    }
    remove()
  }

  const removeParagraph = (
    paragraphIndex: number,
    location: LearningGapPromptLocation
  ) => {
    const paragraph = promptParagraphs[paragraphIndex]
    if (!paragraph) return
    const gapIds =
      paragraph.content.flatMap((node) =>
        node.type === 'gap' ? [node.gapId] : []
      ) ?? []
    const remove = () =>
      onChange((current) => {
        if (current.kind !== 'GAPS') return current
        const currentParagraph = getGapPromptParagraphs(current.prompt)[
          paragraphIndex
        ]
        if (!currentParagraph) return current
        const removedGapIds = new Set(gapIds)
        const prompt = removeGapPromptParagraph(current.prompt, location)
        return {
          ...current,
          prompt,
          configuration: {
            gaps: current.configuration.gaps.filter(
              (gap) => !removedGapIds.has(gap.gapId)
            ),
          },
          solution: {
            gaps: current.solution.gaps.filter(
              (gap) => !removedGapIds.has(gap.gapId)
            ),
          },
        }
      })
    const hasText = paragraph.content.some(
      (node) => node.type === 'text' && node.text.length > 0
    )
    if (hasText || hasGapAnswerContent(question, gapIds)) {
      requestConfirmation({
        action: 'change-question-type',
        title: 'Remove paragraph and gaps?',
        description:
          'Removing this paragraph deletes its text and any gap options or accepted answers it contains.',
        onConfirm: remove,
      })
      return
    }
    remove()
  }

  return (
    <section className='space-y-5 rounded-lg border p-4'>
      <div>
        <h4 className='font-medium'>Prompt and gaps</h4>
        <p className='text-muted-foreground text-sm'>
          Build the prompt from text segments and gap markers. Each marker has
          its own answer settings below.
        </p>
      </div>
      {promptParagraphs.map(({ location, content }, paragraphIndex) => (
        <div
          className='bg-muted/30 space-y-3 rounded-md p-3'
          key={promptParagraphKey(location)}
        >
          <div className='space-y-3'>
            {content.map((node, nodeIndex) => (
              <div
                className='bg-background rounded-md border p-3'
                key={node.type === 'gap' ? node.gapId : `text-${nodeIndex}`}
              >
                {node.type === 'text' ? (
                  <div className='flex flex-wrap items-center gap-2'>
                    <Input
                      className='min-w-40 flex-1'
                      aria-label={`Prompt text ${paragraphIndex + 1}.${nodeIndex + 1}`}
                      value={node.text}
                      onChange={(event) =>
                        updatePromptNode(location, nodeIndex, (current) =>
                          current.type === 'text'
                            ? { ...current, text: event.target.value }
                            : current
                        )
                      }
                    />
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      aria-label={`Move prompt segment ${nodeIndex + 1} up`}
                      disabled={nodeIndex === 0}
                      onClick={() =>
                        updatePromptNodes(location, (nodes) =>
                          moveLearningItem(nodes, nodeIndex, nodeIndex - 1)
                        )
                      }
                    >
                      Move up
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      aria-label={`Move prompt segment ${nodeIndex + 1} down`}
                      disabled={nodeIndex === content.length - 1}
                      onClick={() =>
                        updatePromptNodes(location, (nodes) =>
                          moveLearningItem(nodes, nodeIndex, nodeIndex + 1)
                        )
                      }
                    >
                      Move down
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={`Remove prompt text ${paragraphIndex + 1}.${nodeIndex + 1}`}
                      onClick={() =>
                        removePromptNode(paragraphIndex, location, nodeIndex)
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <LearningGapEditor
                    question={question}
                    gapId={node.gapId}
                    gapNumber={gapNumbers.get(node.gapId) ?? paragraphIndex + 1}
                    onChange={onChange}
                    requestConfirmation={requestConfirmation}
                    onMoveUp={() =>
                      updatePromptNodes(location, (nodes) =>
                        moveLearningItem(nodes, nodeIndex, nodeIndex - 1)
                      )
                    }
                    onMoveDown={() =>
                      updatePromptNodes(location, (nodes) =>
                        moveLearningItem(nodes, nodeIndex, nodeIndex + 1)
                      )
                    }
                    onRemove={() =>
                      removePromptNode(paragraphIndex, location, nodeIndex)
                    }
                    canMoveUp={nodeIndex > 0}
                    canMoveDown={nodeIndex < content.length - 1}
                  />
                )}
              </div>
            ))}
          </div>
          <div className='flex flex-wrap gap-2'>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => addTextSegment(location)}
            >
              Add text segment
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              disabled={question.configuration.gaps.length >= 20}
              onClick={() => addGap(location)}
            >
              Add gap
            </Button>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              aria-label={`Remove ${promptParagraphLabel(location, paragraphIndex)}`}
              onClick={() => removeParagraph(paragraphIndex, location)}
            >
              Remove paragraph
            </Button>
          </div>
        </div>
      ))}
      {promptParagraphs.length === 0 && (
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => addTextSegment()}
          >
            Add text segment
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={question.configuration.gaps.length >= 20}
            onClick={() => addGap()}
          >
            Add gap
          </Button>
        </div>
      )}
      <Button
        type='button'
        size='sm'
        variant='outline'
        onClick={() => addTextSegment()}
      >
        Add paragraph
      </Button>
    </section>
  )
}

function LearningGapEditor({
  question,
  gapId,
  gapNumber,
  onChange,
  requestConfirmation,
  onMoveUp,
  onMoveDown,
  onRemove,
  canMoveUp,
  canMoveDown,
}: {
  question: LearningGapsQuestion
  gapId: string
  gapNumber: number
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
  requestConfirmation: RequestLearningConfirmation
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
  canMoveUp: boolean
  canMoveDown: boolean
}) {
  const definition = question.configuration.gaps.find(
    (candidate) => candidate.gapId === gapId
  )
  const solution = question.solution.gaps.find(
    (candidate) => candidate.gapId === gapId
  )
  if (!definition || !solution || definition.mode !== solution.mode)
    return <p role='alert'>Gap data for this prompt marker is incomplete.</p>

  const changeMode = (mode: 'TEXT' | 'SELECT') => {
    const apply = () =>
      onChange((current) => {
        if (current.kind !== 'GAPS') return current
        const nextDefinition =
          mode === 'TEXT'
            ? { gapId, mode: 'TEXT' as const }
            : {
                gapId,
                mode,
                options: [
                  {
                    optionId: crypto.randomUUID(),
                    label: documentFromText(''),
                  },
                  {
                    optionId: crypto.randomUUID(),
                    label: documentFromText(''),
                  },
                ],
              }
        return {
          ...current,
          configuration: {
            gaps: current.configuration.gaps.map((candidate) =>
              candidate.gapId !== gapId
                ? candidate
                : nextDefinition.mode === 'TEXT'
                  ? nextDefinition
                  : { gapId, mode: 'SELECT', options: nextDefinition.options }
            ),
          },
          solution: {
            gaps: current.solution.gaps.map((candidate) =>
              candidate.gapId !== gapId
                ? candidate
                : mode === 'TEXT'
                  ? { gapId, mode: 'TEXT', acceptedAnswers: [''] }
                  : { gapId, mode: 'SELECT', correctOptionId: null }
            ),
          },
        }
      })
    const hasContent =
      definition.mode === 'TEXT'
        ? solution.mode === 'TEXT' &&
          solution.acceptedAnswers.some((answer) => answer.length > 0)
        : definition.options.some(
            (option) => textFromDocument(option.label).length > 0
          ) ||
          (solution.mode === 'SELECT' && solution.correctOptionId !== null)
    if (hasContent) {
      requestConfirmation({
        action: 'change-question-type',
        title: 'Change gap answer mode?',
        description:
          definition.mode === 'TEXT'
            ? 'Changing this gap to selectable answers will remove its accepted text answers.'
            : 'Changing this gap to a typed answer will remove its options and selected answer.',
        onConfirm: apply,
      })
      return
    }
    apply()
  }

  return (
    <div className='w-full space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <strong>Gap {gapNumber} answer</strong>
        <div className='flex gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move gap ${gapNumber} up`}
            disabled={!canMoveUp}
            onClick={onMoveUp}
          >
            Move up
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move gap ${gapNumber} down`}
            disabled={!canMoveDown}
            onClick={onMoveDown}
          >
            Move down
          </Button>
          <Button type='button' size='sm' variant='ghost' onClick={onRemove}>
            Remove gap
          </Button>
        </div>
      </div>
      <label className='flex items-center gap-2 text-sm'>
        Answer mode
        <select
          className='border-input bg-background h-9 rounded-md border px-2'
          aria-label={`Gap ${gapNumber} answer mode`}
          value={definition.mode}
          onChange={(event) => {
            if (
              event.target.value === 'TEXT' ||
              event.target.value === 'SELECT'
            )
              changeMode(event.target.value)
          }}
        >
          <option value='TEXT'>Typed answer</option>
          <option value='SELECT'>Select an option</option>
        </select>
      </label>
      {definition.mode === 'TEXT' && solution.mode === 'TEXT' ? (
        <fieldset className='space-y-2'>
          <legend className='text-sm font-medium'>Accepted answers</legend>
          {solution.acceptedAnswers.map((answer, index) => (
            <div className='flex flex-wrap items-center gap-2' key={index}>
              <Input
                className='min-w-40 flex-1'
                aria-label={`Gap ${gapNumber} accepted answer ${index + 1}`}
                value={answer}
                onChange={(event) =>
                  onChange((current) =>
                    updateGapSolution(current, gapId, (candidate) =>
                      candidate.mode === 'TEXT'
                        ? {
                            ...candidate,
                            acceptedAnswers: candidate.acceptedAnswers.map(
                              (value, candidateIndex) =>
                                candidateIndex === index
                                  ? event.target.value
                                  : value
                            ),
                          }
                        : candidate
                    )
                  )
                }
              />
              <Button
                type='button'
                size='sm'
                variant='outline'
                aria-label={`Move gap ${gapNumber} answer ${index + 1} up`}
                disabled={index === 0}
                onClick={() =>
                  onChange((current) =>
                    updateGapSolution(current, gapId, (candidate) =>
                      candidate.mode === 'TEXT'
                        ? {
                            ...candidate,
                            acceptedAnswers: moveLearningItem(
                              candidate.acceptedAnswers,
                              index,
                              index - 1
                            ),
                          }
                        : candidate
                    )
                  )
                }
              >
                Move up
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                aria-label={`Move gap ${gapNumber} answer ${index + 1} down`}
                disabled={index === solution.acceptedAnswers.length - 1}
                onClick={() =>
                  onChange((current) =>
                    updateGapSolution(current, gapId, (candidate) =>
                      candidate.mode === 'TEXT'
                        ? {
                            ...candidate,
                            acceptedAnswers: moveLearningItem(
                              candidate.acceptedAnswers,
                              index,
                              index + 1
                            ),
                          }
                        : candidate
                    )
                  )
                }
              >
                Move down
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                aria-label={`Remove gap ${gapNumber} answer ${index + 1}`}
                onClick={() =>
                  onChange((current) =>
                    updateGapSolution(current, gapId, (candidate) =>
                      candidate.mode === 'TEXT'
                        ? {
                            ...candidate,
                            acceptedAnswers: candidate.acceptedAnswers.filter(
                              (_, candidateIndex) => candidateIndex !== index
                            ),
                          }
                        : candidate
                    )
                  )
                }
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={solution.acceptedAnswers.length >= 20}
            onClick={() =>
              onChange((current) =>
                updateGapSolution(current, gapId, (candidate) =>
                  candidate.mode === 'TEXT'
                    ? {
                        ...candidate,
                        acceptedAnswers: [...candidate.acceptedAnswers, ''],
                      }
                    : candidate
                )
              )
            }
          >
            Add accepted answer
          </Button>
        </fieldset>
      ) : definition.mode === 'SELECT' && solution.mode === 'SELECT' ? (
        <fieldset className='space-y-2'>
          <legend className='text-sm font-medium'>
            Options. Select the correct answer.
          </legend>
          <RadioGroup
            value={solution.correctOptionId ?? ''}
            aria-label={`Correct answer for gap ${gapNumber}`}
            onValueChange={(correctOptionId) =>
              onChange((current) =>
                updateGapSolution(current, gapId, (candidate) =>
                  candidate.mode === 'SELECT'
                    ? { ...candidate, correctOptionId }
                    : candidate
                )
              )
            }
          >
            {definition.options.map((option, index) => (
              <div
                className='flex flex-wrap items-center gap-2'
                key={option.optionId}
              >
                <RadioGroupItem
                  value={option.optionId}
                  aria-label={`Correct option ${index + 1} for gap ${gapNumber}`}
                />
                <Input
                  className='min-w-40 flex-1'
                  aria-label={`Gap ${gapNumber} option ${index + 1}`}
                  value={textFromDocument(option.label)}
                  onChange={(event) =>
                    onChange((current) =>
                      updateGapDefinition(current, gapId, (candidate) =>
                        candidate.mode === 'SELECT'
                          ? {
                              ...candidate,
                              options: candidate.options.map((value) =>
                                value.optionId === option.optionId
                                  ? {
                                      ...value,
                                      label: documentFromText(
                                        event.target.value
                                      ),
                                    }
                                  : value
                              ),
                            }
                          : candidate
                      )
                    )
                  }
                />
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  aria-label={`Move gap ${gapNumber} option ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() =>
                    onChange((current) =>
                      updateGapDefinition(current, gapId, (candidate) =>
                        candidate.mode === 'SELECT'
                          ? {
                              ...candidate,
                              options: moveLearningItem(
                                candidate.options,
                                index,
                                index - 1
                              ),
                            }
                          : candidate
                      )
                    )
                  }
                >
                  Move up
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  aria-label={`Move gap ${gapNumber} option ${index + 1} down`}
                  disabled={index === definition.options.length - 1}
                  onClick={() =>
                    onChange((current) =>
                      updateGapDefinition(current, gapId, (candidate) =>
                        candidate.mode === 'SELECT'
                          ? {
                              ...candidate,
                              options: moveLearningItem(
                                candidate.options,
                                index,
                                index + 1
                              ),
                            }
                          : candidate
                      )
                    )
                  }
                >
                  Move down
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  aria-label={`Remove gap ${gapNumber} option ${index + 1}`}
                  onClick={() =>
                    onChange((current) => {
                      const next = updateGapDefinition(
                        current,
                        gapId,
                        (candidate) =>
                          candidate.mode === 'SELECT'
                            ? {
                                ...candidate,
                                options: candidate.options.filter(
                                  (value) => value.optionId !== option.optionId
                                ),
                              }
                            : candidate
                      )
                      return updateGapSolution(next, gapId, (candidate) =>
                        candidate.mode === 'SELECT' &&
                        candidate.correctOptionId === option.optionId
                          ? { ...candidate, correctOptionId: null }
                          : candidate
                      )
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </RadioGroup>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={definition.options.length >= 10}
            onClick={() =>
              onChange((current) =>
                updateGapDefinition(current, gapId, (candidate) =>
                  candidate.mode === 'SELECT'
                    ? {
                        ...candidate,
                        options: [
                          ...candidate.options,
                          {
                            optionId: crypto.randomUUID(),
                            label: documentFromText(''),
                          },
                        ],
                      }
                    : candidate
                )
              )
            }
          >
            Add option
          </Button>
        </fieldset>
      ) : null}
    </div>
  )
}

function updateGapDefinition(
  question: LearningQuestion,
  gapId: string,
  update: (
    definition: LearningGapsQuestion['configuration']['gaps'][number]
  ) => LearningGapsQuestion['configuration']['gaps'][number]
): LearningQuestion {
  if (question.kind !== 'GAPS') return question
  return {
    ...question,
    configuration: {
      gaps: question.configuration.gaps.map((definition) =>
        definition.gapId === gapId ? update(definition) : definition
      ),
    },
  }
}

function updateGapSolution(
  question: LearningQuestion,
  gapId: string,
  update: (
    solution: LearningGapsQuestion['solution']['gaps'][number]
  ) => LearningGapsQuestion['solution']['gaps'][number]
): LearningQuestion {
  if (question.kind !== 'GAPS') return question
  return {
    ...question,
    solution: {
      gaps: question.solution.gaps.map((solution) =>
        solution.gapId === gapId ? update(solution) : solution
      ),
    },
  }
}

function hasGapAnswerContent(
  question: LearningGapsQuestion,
  gapIds: readonly string[]
): boolean {
  return (
    question.configuration.gaps.some(
      (gap) =>
        gapIds.includes(gap.gapId) &&
        gap.mode === 'SELECT' &&
        gap.options.some((option) => textFromDocument(option.label).length > 0)
    ) ||
    question.solution.gaps.some(
      (solution) =>
        gapIds.includes(solution.gapId) &&
        (solution.mode === 'TEXT'
          ? solution.acceptedAnswers.some((answer) => answer.length > 0)
          : solution.correctOptionId !== null)
    )
  )
}

function orderQuestionGapsByPrompt(
  question: LearningGapsQuestion
): LearningGapsQuestion {
  const order = new Map(
    getGapPromptParagraphs(question.prompt)
      .flatMap(({ content }) =>
        content.flatMap((node) => (node.type === 'gap' ? [node.gapId] : []))
      )
      .map((gapId, index) => [gapId, index] as const)
  )
  const sortByPrompt = <T extends { gapId: string }>(items: T[]): T[] =>
    [...items].sort(
      (left, right) =>
        (order.get(left.gapId) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(right.gapId) ?? Number.MAX_SAFE_INTEGER)
    )
  return {
    ...question,
    configuration: {
      gaps: sortByPrompt(question.configuration.gaps),
    },
    solution: {
      gaps: sortByPrompt(question.solution.gaps),
    },
  }
}

function promptParagraphKey(location: LearningGapPromptLocation): string {
  return location.kind === 'paragraph'
    ? `paragraph-${location.blockIndex}`
    : `list-item-paragraph-${location.blockIndex}-${location.listItemIndex}-${location.paragraphIndex}`
}

function promptParagraphLabel(
  location: LearningGapPromptLocation,
  paragraphIndex: number
): string {
  return location.kind === 'paragraph'
    ? `paragraph ${paragraphIndex + 1}`
    : `list item ${location.listItemIndex + 1}, paragraph ${location.paragraphIndex + 1}`
}
