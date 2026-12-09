import type { ReactNode } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Checkbox } from '@/shared/ui/core/checkbox'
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
  type LearningPlayerContent as PlayerContentModel,
  textFromDocument,
} from '../model/learning-content'
import { readMatchingAnswerValues } from '../model/learning-matching-answer'
import {
  type LearningAnswerValue,
  MAX_TEXT_ANSWER_GRAPHEMES,
  isPersistableTextAnswer,
  readGapAnswerValues,
  tryCountTextAnswerGraphemes,
} from '../model/learning-text-answer'
import { LearningGroupMaterial } from './learning-group-material'

type PlayerQuestion = PlayerContentModel['groups'][number]['questions'][number]

type LearningPlayerHandlers = {
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
  onTextChange: (questionId: string, value: string) => void
  onGapChange: (questionId: string, gapId: string, value: string) => void
  onMatchingChange: (
    questionId: string,
    leftId: string,
    rightId: string | null
  ) => void
}

export function LearningPlayerContent({
  content,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  answers,
  disabled,
}: LearningPlayerHandlers & {
  content: PlayerContentModel
  answers: Readonly<Record<string, LearningAnswerValue>>
  disabled: boolean
}) {
  const questionNumbers = new Map(
    content.groups
      .flatMap((group) => group.questions)
      .map((question, index) => [question.questionId, index + 1])
  )

  return (
    <div className='space-y-5'>
      {content.groups.map((group) => (
        <section
          key={group.groupId}
          className='space-y-4 rounded-xl border p-5'
        >
          {group.title && (
            <h2 className='text-xl font-semibold'>{group.title}</h2>
          )}
          <LearningGroupMaterial
            instruction={group.instruction}
            material={group.material}
          />
          {group.questions.map((question) => (
            <PlayerQuestion
              key={question.questionId}
              question={question}
              questionNumber={questionNumbers.get(question.questionId) ?? 0}
              answers={answers}
              onChoose={onChoose}
              onTextChange={onTextChange}
              onGapChange={onGapChange}
              onMatchingChange={onMatchingChange}
              disabled={disabled}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

function PlayerQuestion({
  question,
  questionNumber,
  answers,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  disabled,
}: LearningPlayerHandlers & {
  question: PlayerQuestion
  questionNumber: number
  answers: Readonly<Record<string, LearningAnswerValue>>
  disabled: boolean
}) {
  const answer = answers[question.questionId]
  const textAnswer = typeof answer === 'string' ? answer : ''

  return (
    <fieldset className='space-y-3 border-t pt-4' disabled={disabled}>
      {question.kind === 'GAPS' ? (
        <legend className='sr-only'>Question {questionNumber}</legend>
      ) : (
        <legend className='font-medium whitespace-pre-wrap'>
          {questionNumber}. {textFromDocument(question.prompt)}
        </legend>
      )}
      <QuestionAnswerInput
        question={question}
        questionNumber={questionNumber}
        answer={answer}
        textAnswer={textAnswer}
        onChoose={onChoose}
        onTextChange={onTextChange}
        onGapChange={onGapChange}
        onMatchingChange={onMatchingChange}
        disabled={disabled}
      />
    </fieldset>
  )
}

function QuestionAnswerInput({
  question,
  questionNumber,
  answer,
  textAnswer,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  disabled,
}: LearningPlayerHandlers & {
  question: PlayerQuestion
  questionNumber: number
  answer: LearningAnswerValue | undefined
  textAnswer: string
  disabled: boolean
}) {
  switch (question.kind) {
    case 'SINGLE_CHOICE':
      return (
        <RadioGroup
          aria-label={`Answer for question ${questionNumber}`}
          value={typeof answer === 'string' ? answer : ''}
          disabled={disabled}
          onValueChange={(optionId) =>
            onChoose(question.questionId, optionId, question.kind)
          }
        >
          {question.options.map((option, index) => (
            <ChoiceOption
              key={option.optionId}
              questionId={question.questionId}
              optionId={option.optionId}
              index={index}
              label={textFromDocument(option.label)}
              control={
                <RadioGroupItem
                  id={`answer-${question.questionId}-${option.optionId}`}
                  className='mt-1'
                  value={option.optionId}
                />
              }
            />
          ))}
        </RadioGroup>
      )
    case 'MULTIPLE_CHOICE':
      return (
        <fieldset className='space-y-2'>
          <legend className='sr-only'>
            Select all that apply for question {questionNumber}
          </legend>
          <div>
            {question.options.map((option, index) => (
              <ChoiceOption
                key={option.optionId}
                questionId={question.questionId}
                optionId={option.optionId}
                index={index}
                label={textFromDocument(option.label)}
                control={
                  <Checkbox
                    id={`answer-${question.questionId}-${option.optionId}`}
                    className='mt-1'
                    checked={
                      Array.isArray(answer) && answer.includes(option.optionId)
                    }
                    disabled={disabled}
                    onCheckedChange={() =>
                      onChoose(
                        question.questionId,
                        option.optionId,
                        question.kind
                      )
                    }
                  />
                }
              />
            ))}
          </div>
        </fieldset>
      )
    case 'TEXT': {
      const graphemeCount = tryCountTextAnswerGraphemes(textAnswer)
      return (
        <div className='space-y-1'>
          <Textarea
            aria-label={`Text answer for question ${questionNumber}`}
            value={textAnswer}
            rows={2}
            onChange={(event) =>
              onTextChange(question.questionId, event.target.value)
            }
            placeholder='Type your answer'
          />
          <TextAnswerLengthCounter
            graphemeCount={graphemeCount}
            unavailableMessage='This browser cannot validate text answer length. Update your browser to submit this answer.'
            className='block text-right'
          />
          {!isPersistableTextAnswer(textAnswer) && (
            <p role='alert' className='text-destructive text-xs'>
              Remove unsupported NUL or invalid Unicode characters.
            </p>
          )}
        </div>
      )
    }
    case 'GAPS':
      return (
        <GapQuestionAnswer
          question={question}
          questionNumber={questionNumber}
          answers={readGapAnswerValues(
            { [question.questionId]: answer ?? '' },
            question.questionId
          )}
          disabled={disabled}
          onChange={onGapChange}
        />
      )
    case 'MATCHING':
      return (
        <MatchingQuestionAnswer
          question={question}
          questionNumber={questionNumber}
          selected={readMatchingAnswerValues(
            { [question.questionId]: answer ?? '' },
            question.questionId
          )}
          disabled={disabled}
          onChange={onMatchingChange}
        />
      )
  }
}

function ChoiceOption({
  questionId,
  optionId,
  index,
  label,
  control,
}: {
  questionId: string
  optionId: string
  index: number
  label: string
  control: ReactNode
}) {
  const inputId = `answer-${questionId}-${optionId}`
  return (
    <label
      htmlFor={inputId}
      className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
    >
      {control}
      <span className='whitespace-pre-wrap'>
        {String.fromCodePoint(65 + index)}. {label}
      </span>
    </label>
  )
}

function MatchingQuestionAnswer({
  question,
  questionNumber,
  selected,
  disabled,
  onChange,
}: {
  question: Extract<PlayerQuestion, { kind: 'MATCHING' }>
  questionNumber: number
  selected: Readonly<Record<string, string>>
  disabled: boolean
  onChange: (questionId: string, leftId: string, rightId: string | null) => void
}) {
  return (
    <fieldset
      aria-label={`Match each item for question ${questionNumber}`}
      className='space-y-3'
    >
      <legend className='sr-only'>Matching answers</legend>
      <p className='text-muted-foreground text-sm' aria-live='polite'>
        {Object.keys(selected).length} of {question.configuration.left.length}{' '}
        matches selected
      </p>
      {question.configuration.left.map((leftElement) => {
        const selectedRightId = selected[leftElement.elementId]
        const selectedRightIds = new Set(
          Object.entries(selected)
            .filter(([leftId]) => leftId !== leftElement.elementId)
            .map(([, rightId]) => rightId)
        )
        return (
          <div
            key={leftElement.elementId}
            className='flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center'
          >
            <span className='min-w-0 flex-1 whitespace-pre-wrap'>
              {textFromDocument(leftElement.label)}
            </span>
            <Select
              value={selectedRightId ?? ''}
              disabled={disabled}
              onValueChange={(rightId) =>
                onChange(question.questionId, leftElement.elementId, rightId)
              }
            >
              <SelectTrigger
                aria-label={`Match for ${textFromDocument(leftElement.label)}`}
                className='w-full sm:w-64'
              >
                <SelectValue placeholder='Choose a match…' />
              </SelectTrigger>
              <SelectContent>
                {question.configuration.right.map((rightElement) => (
                  <SelectItem
                    key={rightElement.elementId}
                    value={rightElement.elementId}
                    disabled={selectedRightIds.has(rightElement.elementId)}
                  >
                    {textFromDocument(rightElement.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedRightId && (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={disabled}
                aria-label={`Clear match for ${textFromDocument(leftElement.label)}`}
                onClick={() =>
                  onChange(question.questionId, leftElement.elementId, null)
                }
              >
                Clear
              </Button>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}

function GapQuestionAnswer({
  question,
  questionNumber,
  answers,
  disabled,
  onChange,
}: {
  question: Extract<PlayerQuestion, { kind: 'GAPS' }>
  questionNumber: number
  answers: Readonly<Record<string, string>>
  disabled: boolean
  onChange: (questionId: string, gapId: string, value: string) => void
}) {
  const promptOrder = new Map<string, number>()
  question.prompt.content.forEach((block) => {
    if (block.type === 'paragraph') {
      block.content.forEach((node) => {
        if (node.type === 'gap' && !promptOrder.has(node.gapId))
          promptOrder.set(node.gapId, promptOrder.size)
      })
      return
    }
    block.content.forEach((item) =>
      item.content.forEach((paragraph) =>
        paragraph.content.forEach((node) => {
          if (node.type === 'gap' && !promptOrder.has(node.gapId))
            promptOrder.set(node.gapId, promptOrder.size)
        })
      )
    )
  })
  const renderParagraph = (
    paragraph: Extract<
      Extract<PlayerQuestion, { kind: 'GAPS' }>['prompt']['content'][number],
      { type: 'paragraph' }
    >,
    key: string
  ) => (
    <p key={key}>
      {paragraph.content.map((node, nodeIndex) => {
        if (node.type === 'text') return node.text
        const gapIndex = question.configuration.gaps.findIndex(
          (gap) => gap.gapId === node.gapId
        )
        const gap = question.configuration.gaps[gapIndex]
        if (!gap) return null
        return (
          <GapAnswerField
            key={node.gapId}
            gap={gap}
            gapNumber={(promptOrder.get(node.gapId) ?? nodeIndex) + 1}
            questionNumber={questionNumber}
            disabled={disabled}
            value={answers[node.gapId] ?? ''}
            onChange={(value) =>
              onChange(question.questionId, node.gapId, value)
            }
          />
        )
      })}
    </p>
  )
  return (
    <div className='leading-9 font-medium whitespace-pre-wrap'>
      {question.prompt.content.map((block, blockIndex) =>
        block.type === 'paragraph' ? (
          renderParagraph(block, `prompt-${blockIndex}`)
        ) : block.type === 'bulletList' ? (
          <ul key={`prompt-list-${blockIndex}`} className='list-disc pl-6'>
            {block.content.map((item, itemIndex) => (
              <li key={`prompt-list-${blockIndex}-item-${itemIndex}`}>
                {item.content.map((paragraph, paragraphIndex) =>
                  renderParagraph(
                    paragraph,
                    `prompt-${blockIndex}-${itemIndex}-${paragraphIndex}`
                  )
                )}
              </li>
            ))}
          </ul>
        ) : (
          <ol key={`prompt-list-${blockIndex}`} className='list-decimal pl-6'>
            {block.content.map((item, itemIndex) => (
              <li key={`prompt-list-${blockIndex}-item-${itemIndex}`}>
                {item.content.map((paragraph, paragraphIndex) =>
                  renderParagraph(
                    paragraph,
                    `prompt-${blockIndex}-${itemIndex}-${paragraphIndex}`
                  )
                )}
              </li>
            ))}
          </ol>
        )
      )}
    </div>
  )
}

function GapAnswerField({
  gap,
  gapNumber,
  questionNumber,
  disabled,
  value,
  onChange,
}: {
  gap: Extract<
    PlayerQuestion,
    { kind: 'GAPS' }
  >['configuration']['gaps'][number]
  gapNumber: number
  questionNumber: number
  disabled: boolean
  value: string
  onChange: (value: string) => void
}) {
  const label = `Answer for gap ${gapNumber} in question ${questionNumber}`
  if (gap.mode === 'TEXT') {
    const graphemeCount = tryCountTextAnswerGraphemes(value)
    return (
      <span className='mx-1 inline-flex flex-col align-middle'>
        <Input
          aria-label={label}
          className='h-9 w-36'
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <TextAnswerLengthCounter
          graphemeCount={graphemeCount}
          unavailableMessage='Update browser to validate length'
        />
      </span>
    )
  }
  return (
    <Select
      value={value || undefined}
      disabled={disabled}
      onValueChange={onChange}
    >
      <SelectTrigger
        aria-label={label}
        className='mx-1 inline-flex h-9 w-auto min-w-32 align-middle'
      >
        <SelectValue placeholder='Choose…' />
      </SelectTrigger>
      <SelectContent>
        {gap.options.map((option) => (
          <SelectItem key={option.optionId} value={option.optionId}>
            {textFromDocument(option.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function TextAnswerLengthCounter({
  graphemeCount,
  unavailableMessage,
  className = '',
}: {
  graphemeCount: number | null
  unavailableMessage: string
  className?: string
}) {
  const tooLong =
    graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES
  const countLabel =
    graphemeCount === null
      ? unavailableMessage
      : `${graphemeCount}/${MAX_TEXT_ANSWER_GRAPHEMES}`
  const overflowLabel = tooLong ? ' · Maximum length exceeded' : ''
  return (
    <span
      className={`${className} text-right text-xs ${tooLong ? 'text-destructive' : 'text-muted-foreground'}`}
      aria-live='polite'
      aria-atomic='true'
    >
      {countLabel}
      {overflowLabel}
    </span>
  )
}
