'use client'

import { useLayoutEffect, useRef } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  GAP_LIMITS,
  GAP_MODE,
  type LearningQuestion,
  QUESTION_KIND,
  applyGapPromptEdit,
  gapIdsFromDocument,
  insertGapPlaceholder,
  parseGapPrompt,
  renderGapPrompt,
} from '@/entities/learning'
import { GapDefinitionFields } from './gaps-question/gap-definition-fields'
import {
  type GapDefinition,
  type GapsQuestion,
  emptyGapSolution,
} from './gaps-question/gap-model'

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
        className='border-primary text-primary hover:text-primary'
        disabled={question.configuration.gaps.length >= GAP_LIMITS.MAX}
        onClick={addGap}
      >
        Insert gap
      </Button>
      <div className='grid gap-4 md:grid-cols-2'>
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
      </div>
    </fieldset>
  )
}
