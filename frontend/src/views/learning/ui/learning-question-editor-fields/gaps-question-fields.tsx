'use client'

import { useLayoutEffect, useRef } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningQuestion,
  applyGapPromptEdit,
  createEmptyOption,
  createEmptyOptions,
  documentFromText,
  gapIdsFromDocument,
  insertGapPlaceholder,
  parseGapPrompt,
  renderGapPrompt,
  textFromDocument,
} from '../../model/learning-content'
import {
  CHOICE_OPTION_LIMITS,
  GAP_LIMITS,
  GAP_MODE,
  QUESTION_KIND,
} from '../../model/learning-question-constants'
import { MAX_TEXT_ANSWER_ALTERNATIVES } from '../../model/learning-text-answer'
import { moveLearningItem } from '../../model/move-learning-item'

type GapsQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type GapDefinition = GapsQuestion['configuration']['gaps'][number]
type GapSolution = GapsQuestion['solution']['gaps'][number]
type SelectGap = Extract<GapDefinition, { mode: typeof GAP_MODE.SELECT }>
type GapMode = GapDefinition['mode']

function isGapMode(value: string): value is GapMode {
  return Object.values<string>(GAP_MODE).includes(value)
}

function emptyGapSolution(gap: GapDefinition): GapSolution {
  return gap.mode === GAP_MODE.TEXT
    ? { gapId: gap.gapId, mode: gap.mode, acceptedAnswers: [''] }
    : { gapId: gap.gapId, mode: gap.mode, correctOptionId: null }
}

export function GapsQuestionFields({
  question,
  onChange,
}: {
  question: GapsQuestion
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const nextCursor = useRef<number | null>(null)
  const editablePrompt = renderGapPrompt(question.prompt)
  const promptGapIds = gapIdsFromDocument(question.prompt)
  const definitionsById = new Map(
    question.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
  )
  const solutionsById = new Map(
    question.solution.gaps.map(
      (solution) => [solution.gapId, solution] as const
    )
  )

  useLayoutEffect(() => {
    const cursor = nextCursor.current
    if (cursor === null || !promptRef.current) return
    promptRef.current.focus()
    promptRef.current.setSelectionRange(cursor, cursor)
    nextCursor.current = null
  }, [question.prompt])

  const updatePrompt = (value: string, addedGap?: GapDefinition) =>
    onChange((current) => {
      if (current.kind !== QUESTION_KIND.GAPS) return current
      const prompt = parseGapPrompt(value, current.prompt, addedGap?.gapId)
      const gapIds = gapIdsFromDocument(prompt)
      const nextDefinitions = new Map(
        current.configuration.gaps.map((gap) => [gap.gapId, gap] as const)
      )
      const nextSolutions = new Map(
        current.solution.gaps.map(
          (solution) => [solution.gapId, solution] as const
        )
      )
      if (addedGap) {
        nextDefinitions.set(addedGap.gapId, addedGap)
        nextSolutions.set(addedGap.gapId, emptyGapSolution(addedGap))
      }
      return {
        ...current,
        prompt,
        configuration: {
          gaps: gapIds.flatMap((gapId) => {
            const definition = nextDefinitions.get(gapId)
            return definition ? [definition] : []
          }),
        },
        solution: {
          gaps: gapIds.flatMap((gapId) => {
            const solution = nextSolutions.get(gapId)
            return solution ? [solution] : []
          }),
        },
      }
    })

  const addGap = () => {
    if (question.configuration.gaps.length >= GAP_LIMITS.MAX) return
    const gapId = crypto.randomUUID()
    const insertion = insertGapPlaceholder(
      editablePrompt,
      promptRef.current?.selectionStart ?? editablePrompt.length,
      promptRef.current?.selectionEnd ?? editablePrompt.length,
      question.configuration.gaps.length + 1
    )
    nextCursor.current = insertion.cursor
    updatePrompt(insertion.value, { gapId, mode: GAP_MODE.TEXT })
  }

  return (
    <fieldset className='space-y-4'>
      <legend className='text-sm font-medium'>Fill-in-the-gaps prompt</legend>
      <Textarea
        ref={promptRef}
        aria-label='Question prompt with gaps'
        value={editablePrompt}
        onChange={(event) => {
          const edit = applyGapPromptEdit(
            editablePrompt,
            event.target.value,
            event.target.selectionEnd
          )
          if (edit.value !== event.target.value)
            nextCursor.current = edit.cursor
          updatePrompt(edit.value)
        }}
        rows={3}
      />
      <p className='text-muted-foreground text-xs'>
        Start a line with “- ” for a bullet or “1. ” for a numbered list.
      </p>
      <p className='text-muted-foreground text-sm'>
        Place the cursor where a blank belongs, then insert it. Removing a blank
        also removes its answer settings.
      </p>
      <Button
        type='button'
        variant='outline'
        disabled={question.configuration.gaps.length >= GAP_LIMITS.MAX}
        onClick={addGap}
      >
        Insert gap
      </Button>
      {promptGapIds.map((gapId, index) => {
        const gap = definitionsById.get(gapId)
        const solution = solutionsById.get(gapId)
        if (!gap || !solution) return null
        return (
          <GapDefinitionFields
            key={gapId}
            gap={gap}
            solution={solution}
            gapNumber={index + 1}
            onChange={(nextGap, nextSolution) =>
              onChange((current) => {
                if (current.kind !== QUESTION_KIND.GAPS) return current
                return {
                  ...current,
                  configuration: {
                    gaps: current.configuration.gaps.map((candidate) =>
                      candidate.gapId === gapId ? nextGap : candidate
                    ),
                  },
                  solution: {
                    gaps: current.solution.gaps.map((candidate) =>
                      candidate.gapId === gapId ? nextSolution : candidate
                    ),
                  },
                }
              })
            }
          />
        )
      })}
    </fieldset>
  )
}

function GapDefinitionFields({
  gap,
  solution,
  gapNumber,
  onChange,
}: {
  gap: GapDefinition
  solution: GapSolution
  gapNumber: number
  onChange: (gap: GapDefinition, solution: GapSolution) => void
}) {
  const changeMode = (mode: string) => {
    if (!isGapMode(mode) || mode === gap.mode) return
    const nextGap: GapDefinition =
      mode === GAP_MODE.TEXT
        ? { gapId: gap.gapId, mode }
        : { gapId: gap.gapId, mode, options: createEmptyOptions() }
    onChange(nextGap, emptyGapSolution(nextGap))
  }

  return (
    <section className='bg-muted/30 space-y-3 rounded-lg p-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h4 className='font-medium'>Gap {gapNumber}</h4>
        <Select value={gap.mode} onValueChange={changeMode}>
          <SelectTrigger aria-label={`Gap ${gapNumber} answer mode`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={GAP_MODE.TEXT}>Type an answer</SelectItem>
            <SelectItem value={GAP_MODE.SELECT}>Choose an option</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <GapSolutionFields
        gap={gap}
        solution={solution}
        gapNumber={gapNumber}
        onChange={onChange}
      />
    </section>
  )
}

function GapSolutionFields({
  gap,
  solution,
  gapNumber,
  onChange,
}: {
  gap: GapDefinition
  solution: GapSolution
  gapNumber: number
  onChange: (gap: GapDefinition, solution: GapSolution) => void
}) {
  if (gap.mode === GAP_MODE.TEXT && solution.mode === GAP_MODE.TEXT)
    return (
      <TextGapSolutionFields
        gapNumber={gapNumber}
        answers={solution.acceptedAnswers}
        onChange={(acceptedAnswers) =>
          onChange(gap, { ...solution, acceptedAnswers })
        }
      />
    )
  if (gap.mode === GAP_MODE.SELECT && solution.mode === GAP_MODE.SELECT)
    return (
      <SelectGapSolutionFields
        gap={gap}
        gapNumber={gapNumber}
        correctOptionId={solution.correctOptionId}
        onChange={onChange}
      />
    )
  return null
}

function TextGapSolutionFields({
  gapNumber,
  answers,
  onChange,
}: {
  gapNumber: number
  answers: string[]
  onChange: (answers: string[]) => void
}) {
  return (
    <div className='space-y-2'>
      <p className='text-muted-foreground text-sm'>Accepted answers</p>
      {answers.map((answer, index) => (
        <div key={`${gapNumber}-${index}`} className='flex gap-2'>
          <Input
            aria-label={`Accepted answer ${index + 1} for gap ${gapNumber}`}
            value={answer}
            onChange={(event) =>
              onChange(
                answers.map((candidate, candidateIndex) =>
                  candidateIndex === index ? event.target.value : candidate
                )
              )
            }
          />
          <Button
            type='button'
            variant='outline'
            aria-label={`Remove accepted answer ${index + 1} from gap ${gapNumber}`}
            onClick={() =>
              onChange(answers.filter((_, itemIndex) => itemIndex !== index))
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type='button'
        variant='outline'
        disabled={answers.length >= MAX_TEXT_ANSWER_ALTERNATIVES}
        onClick={() => onChange([...answers, ''])}
      >
        Add accepted answer
      </Button>
    </div>
  )
}

function SelectGapSolutionFields({
  gap,
  gapNumber,
  correctOptionId,
  onChange,
}: {
  gap: SelectGap
  gapNumber: number
  correctOptionId: string | null
  onChange: (gap: GapDefinition, solution: GapSolution) => void
}) {
  const update = (
    options: SelectGap['options'],
    nextCorrectId = correctOptionId
  ) =>
    onChange(
      { ...gap, options },
      {
        gapId: gap.gapId,
        mode: GAP_MODE.SELECT,
        correctOptionId: nextCorrectId,
      }
    )

  return (
    <fieldset className='space-y-2'>
      <legend className='text-muted-foreground text-sm'>
        Options for gap {gapNumber}. Select the correct answer.
      </legend>
      <RadioGroup
        aria-label={`Correct option for gap ${gapNumber}`}
        value={correctOptionId ?? ''}
        onValueChange={(value) => update(gap.options, value)}
      >
        {gap.options.map((option, index) => (
          <div
            key={option.optionId}
            className='flex flex-wrap items-center gap-2'
          >
            <RadioGroupItem
              id={`gap-${gap.gapId}-${option.optionId}`}
              value={option.optionId}
              aria-label={`Correct option ${index + 1} for gap ${gapNumber}`}
            />
            <Input
              aria-label={`Option ${index + 1} for gap ${gapNumber}`}
              className='min-w-32 flex-1'
              value={textFromDocument(option.label)}
              onChange={(event) =>
                update(
                  gap.options.map((candidate) =>
                    candidate.optionId === option.optionId
                      ? {
                          ...candidate,
                          label: documentFromText(event.target.value),
                        }
                      : candidate
                  )
                )
              }
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={index === 0}
              aria-label={`Move gap ${gapNumber} option ${index + 1} up`}
              onClick={() =>
                update(moveLearningItem(gap.options, index, index - 1))
              }
            >
              Move up
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={index === gap.options.length - 1}
              aria-label={`Move gap ${gapNumber} option ${index + 1} down`}
              onClick={() =>
                update(moveLearningItem(gap.options, index, index + 1))
              }
            >
              Move down
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-label={`Remove gap ${gapNumber} option ${index + 1}`}
              onClick={() => {
                const options = gap.options.filter(
                  (candidate) => candidate.optionId !== option.optionId
                )
                update(
                  options,
                  correctOptionId === option.optionId ? null : correctOptionId
                )
              }}
            >
              Remove
            </Button>
          </div>
        ))}
      </RadioGroup>
      <Button
        type='button'
        variant='outline'
        disabled={gap.options.length >= CHOICE_OPTION_LIMITS.MAX}
        onClick={() => update([...gap.options, createEmptyOption()])}
      >
        Add option
      </Button>
    </fieldset>
  )
}
