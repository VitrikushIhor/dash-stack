'use client'

import { Button } from '@/shared/ui/core/button'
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
  documentFromText,
  stripGapNodes,
  textFromDocument,
} from '../model/learning-content'
import type { RequestLearningConfirmation } from '../model/use-learning-confirmation'
import { GapsQuestionFields } from './learning-question-editor-fields/gaps-question-fields'
import { MatchingQuestionFields } from './learning-question-editor-fields/matching-question-fields'
import { MultipleChoiceQuestionFields } from './learning-question-editor-fields/multiple-choice-question-fields'
import { SingleChoiceQuestionFields } from './learning-question-editor-fields/single-choice-question-fields'
import { TextQuestionFields } from './learning-question-editor-fields/text-question-fields'

export function LearningQuestionEditor({
  question,
  index,
  count,
  canDuplicate,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  requestConfirmation,
}: {
  question: LearningQuestion
  index: number
  count: number
  canDuplicate: boolean
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
  onMove: (to: number) => void
  onDuplicate: () => void
  onRemove: () => void
  requestConfirmation: RequestLearningConfirmation
}) {
  const hasTypeSpecificContent = () =>
    question.kind === 'TEXT'
      ? question.solution.acceptedAnswers.some((answer) => answer.length > 0)
      : question.kind === 'GAPS'
        ? question.configuration.gaps.length > 0
        : question.kind === 'MATCHING'
          ? question.solution.pairs.length > 0 ||
            question.configuration.left.some((element) =>
              textFromDocument(element.label)
            ) ||
            question.configuration.right.some((element) =>
              textFromDocument(element.label)
            )
          : question.kind === 'MULTIPLE_CHOICE'
            ? question.solution.correctOptionIds.length > 0 ||
              question.configuration.options.some((option) =>
                textFromDocument(option.label)
              )
            : question.solution.correctOptionId !== null ||
              question.options.some((option) => textFromDocument(option.label))

  const hasRemovableContent = () => {
    if (
      textFromDocument(question.prompt) ||
      textFromDocument(question.explanation)
    )
      return true
    return hasTypeSpecificContent()
  }
  const remove = () => {
    if (!hasRemovableContent()) {
      onRemove()
      return
    }
    requestConfirmation({
      action: 'remove-question',
      title: 'Remove question',
      description:
        'Delete this question, its answer and type-specific content?',
      onConfirm: onRemove,
    })
  }
  const changeType = (kind: string) => {
    if (
      kind !== 'SINGLE_CHOICE' &&
      kind !== 'MULTIPLE_CHOICE' &&
      kind !== 'TEXT' &&
      kind !== 'GAPS' &&
      kind !== 'MATCHING'
    )
      return
    if (kind === question.kind) return
    const replace = () =>
      onChange((current): LearningQuestion => {
        const plainPrompt =
          current.kind === 'GAPS'
            ? stripGapNodes(current.prompt)
            : current.prompt
        const gapPrompt =
          current.kind === 'GAPS'
            ? current.prompt
            : {
                schemaVersion: 1 as const,
                type: 'doc' as const,
                content: current.prompt.content.map((paragraph) => ({
                  type: 'paragraph' as const,
                  content: paragraph.content.map((node) => ({
                    type: 'text' as const,
                    text: node.text,
                  })),
                })),
              }
        if (kind === 'GAPS')
          return {
            questionId: current.questionId,
            kind: 'GAPS',
            prompt: gapPrompt,
            configuration: { gaps: [] },
            solution: { gaps: [] },
            explanation: current.explanation,
          }
        if (kind === 'MATCHING')
          return {
            questionId: current.questionId,
            kind: 'MATCHING',
            prompt: plainPrompt,
            configuration: {
              left: [
                { elementId: crypto.randomUUID(), label: documentFromText('') },
                { elementId: crypto.randomUUID(), label: documentFromText('') },
              ],
              right: [
                { elementId: crypto.randomUUID(), label: documentFromText('') },
                { elementId: crypto.randomUUID(), label: documentFromText('') },
              ],
            },
            solution: { pairs: [] },
            explanation: current.explanation,
          }
        if (kind === 'TEXT')
          return {
            questionId: current.questionId,
            kind: 'TEXT',
            prompt: plainPrompt,
            configuration: {},
            solution: { acceptedAnswers: [''] },
            explanation: current.explanation,
          }
        if (kind === 'MULTIPLE_CHOICE')
          return {
            questionId: current.questionId,
            kind: 'MULTIPLE_CHOICE',
            prompt: plainPrompt,
            configuration: {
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
            },
            solution: { correctOptionIds: [] },
            explanation: current.explanation,
          }
        return {
          questionId: current.questionId,
          kind: 'SINGLE_CHOICE',
          prompt: plainPrompt,
          options: [
            { optionId: crypto.randomUUID(), label: documentFromText('') },
            { optionId: crypto.randomUUID(), label: documentFromText('') },
          ],
          solution: { correctOptionId: null },
          explanation: current.explanation,
        }
      })
    if (!hasTypeSpecificContent()) {
      replace()
      return
    }
    requestConfirmation({
      action: 'change-question-type',
      title: 'Change question type',
      description:
        question.kind === 'GAPS'
          ? 'Changing the type removes gap markers and gap answer settings. The surrounding prompt text and explanation will be kept.'
          : 'Changing the type clears this question’s answer options, correct answers or accepted answers. The prompt and explanation will be kept.',
      onConfirm: replace,
    })
  }
  const common = (
    <>
      {question.kind !== 'GAPS' && (
        <label className='block space-y-1.5 text-sm font-medium'>
          Question prompt
          <Textarea
            value={textFromDocument(question.prompt)}
            onChange={(event) =>
              onChange((current) => ({
                ...current,
                prompt: documentFromText(event.target.value),
              }))
            }
            rows={2}
          />
        </label>
      )}
      <label className='block space-y-1.5 text-sm font-medium'>
        Explanation after submission
        <Textarea
          value={textFromDocument(question.explanation)}
          onChange={(event) =>
            onChange((current) => ({
              ...current,
              explanation: documentFromText(event.target.value),
            }))
          }
          rows={2}
        />
      </label>
    </>
  )

  return (
    <article className='bg-muted/30 space-y-4 rounded-lg p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-3'>
          <h3 className='font-semibold'>Question {index + 1}</h3>
          <Select value={question.kind} onValueChange={changeType}>
            <SelectTrigger aria-label={`Question ${index + 1} type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='SINGLE_CHOICE'>Single choice</SelectItem>
              <SelectItem value='MULTIPLE_CHOICE'>Multiple choice</SelectItem>
              <SelectItem value='TEXT'>Text answer</SelectItem>
              <SelectItem value='GAPS'>Fill in the gaps</SelectItem>
              <SelectItem value='MATCHING'>Matching pairs</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            Move up
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            Move down
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!canDuplicate}
            onClick={onDuplicate}
          >
            Duplicate
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => void remove()}
          >
            Remove
          </Button>
        </div>
      </div>
      {common}
      {question.kind === 'SINGLE_CHOICE' ? (
        <SingleChoiceQuestionFields
          question={question}
          questionNumber={index + 1}
          onChange={onChange}
        />
      ) : question.kind === 'MULTIPLE_CHOICE' ? (
        <MultipleChoiceQuestionFields
          question={question}
          questionNumber={index + 1}
          onChange={onChange}
        />
      ) : question.kind === 'GAPS' ? (
        <GapsQuestionFields question={question} onChange={onChange} />
      ) : question.kind === 'MATCHING' ? (
        <MatchingQuestionFields question={question} onChange={onChange} />
      ) : (
        <TextQuestionFields question={question} onChange={onChange} />
      )}
    </article>
  )
}
