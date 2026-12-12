import type { ReactNode } from 'react'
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
  type GapPromptParagraph,
  type LearningAnswerValue,
  type LearningPlayerContent as PlayerContentModel,
  textFromDocument,
} from '../model/learning-content'
import {
  GAP_MODE,
  MATCHING_DEFAULT_PROMPT,
  QUESTION_KIND,
} from '../model/learning-question-constants'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  readAnswerMap,
  readAnswerValue,
} from '../model/learning-text-answer'
import { createPlaceholderValue } from '../model/select-placeholder-value'
import { LearningFormattedLabel } from './learning-formatted-label'

export function LearningPlayerContent({
  content,
  onAnswer,
  answers,
  disabled,
}: {
  content: PlayerContentModel
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
  answers: Readonly<Record<string, LearningAnswerValue>>
  disabled: boolean
}) {
  return (
    <div className='space-y-5'>
      {content.groups.map((group, groupIndex) => (
        <section
          key={group.groupId}
          className='space-y-4 rounded-xl border p-5'
        >
          {group.title && (
            <h2 className='text-xl font-semibold'>{group.title}</h2>
          )}
          {textFromDocument(group.instruction) && (
            <p className='text-sm whitespace-pre-wrap'>
              {textFromDocument(group.instruction)}
            </p>
          )}
          {textFromDocument(group.material) && (
            <div className='bg-muted/50 rounded-lg p-4 whitespace-pre-wrap'>
              {textFromDocument(group.material)}
            </div>
          )}
          {group.questions.map((question, questionIndex) => (
            <PlayerQuestionFieldset
              key={question.questionId}
              question={question}
              number={questionNumberOf(content, groupIndex, questionIndex)}
              answers={answers}
              onAnswer={onAnswer}
              disabled={disabled}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

type PlayerQuestion = PlayerContentModel['groups'][number]['questions'][number]
type AnswerProps = {
  number: number
  answers: Readonly<Record<string, LearningAnswerValue>>
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
  disabled: boolean
}

const FIRST_OPTION_LETTER_CODE_POINT = 0x41

function optionLetter(index: number): string {
  return String.fromCodePoint(FIRST_OPTION_LETTER_CODE_POINT + index)
}

function questionNumberOf(
  content: PlayerContentModel,
  groupIndex: number,
  questionIndex: number
): number {
  const previousQuestions = content.groups
    .slice(0, groupIndex)
    .reduce((total, previous) => total + previous.questions.length, 0)
  return previousQuestions + questionIndex + 1
}

function PlayerQuestionFieldset({
  question,
  ...props
}: AnswerProps & { question: PlayerQuestion }) {
  return (
    <fieldset className='space-y-3 border-t pt-4' disabled={props.disabled}>
      {question.kind === QUESTION_KIND.GAPS ? (
        <GapsQuestionPrompt
          question={question}
          questionNumber={props.number}
          answers={props.answers}
          onAnswer={props.onAnswer}
        />
      ) : (
        <legend className='font-medium whitespace-pre-wrap'>
          {props.number}. {promptTextOf(question)}
        </legend>
      )}
      <QuestionAnswerControl question={question} {...props} />
    </fieldset>
  )
}

function QuestionAnswerControl({
  question,
  ...props
}: AnswerProps & { question: PlayerQuestion }) {
  switch (question.kind) {
    case QUESTION_KIND.SINGLE_CHOICE:
      return <SingleChoiceAnswer question={question} {...props} />
    case QUESTION_KIND.MULTIPLE_CHOICE:
      return <MultipleChoiceAnswer question={question} {...props} />
    case QUESTION_KIND.TEXT:
      return <TextAnswer question={question} {...props} />
    case QUESTION_KIND.MATCHING:
      return <MatchingAnswer question={question} {...props} />
    case QUESTION_KIND.GAPS:
      return null
  }
}

function promptTextOf(question: PlayerQuestion): string {
  const text = textFromDocument(question.prompt)
  return question.kind === QUESTION_KIND.MATCHING && !text
    ? MATCHING_DEFAULT_PROMPT
    : text
}

const UNANSWERED_MATCH_VALUE = '__unanswered__'

function MatchingAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<PlayerQuestion, { kind: typeof QUESTION_KIND.MATCHING }>
}) {
  const { left, right } = question.configuration
  const selectedRightIds = readAnswerMap(answers, question.questionId)
  const unansweredValue = createPlaceholderValue(
    right.map(({ elementId }) => elementId),
    UNANSWERED_MATCH_VALUE
  )
  const select = (leftId: string, rightId: string) => {
    const { [leftId]: _previous, ...others } = selectedRightIds
    onAnswer(
      question.questionId,
      rightId === unansweredValue ? others : { ...others, [leftId]: rightId }
    )
  }
  return (
    <div className='space-y-2'>
      {left.map((leftElement, index) => {
        const takenElsewhere = new Set(
          Object.entries(selectedRightIds)
            .filter(([leftId]) => leftId !== leftElement.elementId)
            .map(([, rightId]) => rightId)
        )
        return (
          <div
            key={leftElement.elementId}
            className='grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center'
          >
            <p className='font-normal'>
              {index + 1}. <LearningFormattedLabel label={leftElement.label} />
            </p>
            <Select
              value={selectedRightIds[leftElement.elementId] ?? unansweredValue}
              onValueChange={(rightId) =>
                select(leftElement.elementId, rightId)
              }
            >
              <SelectTrigger
                aria-label={`Match for left item ${index + 1} in question ${number}`}
                disabled={disabled}
              >
                <SelectValue placeholder='Choose a match' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={unansweredValue}>Unanswered</SelectItem>
                {right.map((rightElement) => (
                  <SelectItem
                    key={rightElement.elementId}
                    value={rightElement.elementId}
                    disabled={takenElsewhere.has(rightElement.elementId)}
                  >
                    <LearningFormattedLabel label={rightElement.label} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      })}
    </div>
  )
}

function SingleChoiceAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<
    PlayerQuestion,
    { kind: typeof QUESTION_KIND.SINGLE_CHOICE }
  >
}) {
  const selectedAnswer = answers[question.questionId]
  return (
    <RadioGroup
      aria-label={`Answer for question ${number}`}
      value={typeof selectedAnswer === 'string' ? selectedAnswer : ''}
      disabled={disabled}
      onValueChange={(optionId) => onAnswer(question.questionId, optionId)}
    >
      {question.options.map((option, index) => (
        <label
          key={option.optionId}
          htmlFor={`answer-${question.questionId}-${option.optionId}`}
          className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
        >
          <RadioGroupItem
            id={`answer-${question.questionId}-${option.optionId}`}
            className='mt-1'
            value={option.optionId}
          />
          <span className='whitespace-pre-wrap'>
            {optionLetter(index)}.{' '}
            <LearningFormattedLabel label={option.label} />
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}

function MultipleChoiceAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<
    PlayerQuestion,
    { kind: typeof QUESTION_KIND.MULTIPLE_CHOICE }
  >
}) {
  return (
    <div
      role='group'
      aria-label={`Select all that apply for question ${number}`}
      className='space-y-2'
    >
      {question.options.map((option, index) => {
        const selected = answers[question.questionId]
        const selectedOptionIds = Array.isArray(selected) ? selected : []
        return (
          <label
            key={option.optionId}
            htmlFor={`answer-${question.questionId}-${option.optionId}`}
            className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
          >
            <Checkbox
              id={`answer-${question.questionId}-${option.optionId}`}
              className='mt-1'
              checked={selectedOptionIds.includes(option.optionId)}
              disabled={disabled}
              onCheckedChange={(checked) => {
                const next = new Set(selectedOptionIds)
                if (checked === true) next.add(option.optionId)
                else next.delete(option.optionId)
                onAnswer(question.questionId, [...next])
              }}
            />
            <span className='whitespace-pre-wrap'>
              {optionLetter(index)}.{' '}
              <LearningFormattedLabel label={option.label} />
            </span>
          </label>
        )
      })}
    </div>
  )
}

function TextAnswer({
  question,
  number,
  answers,
  onAnswer,
  disabled,
}: AnswerProps & {
  question: Extract<PlayerQuestion, { kind: typeof QUESTION_KIND.TEXT }>
}) {
  const textAnswer = readAnswerValue(answers, question.questionId)
  return (
    <div className='space-y-1'>
      <Textarea
        aria-label={`Text answer for question ${number}`}
        disabled={disabled}
        value={textAnswer}
        rows={2}
        onChange={(event) => onAnswer(question.questionId, event.target.value)}
        placeholder='Type your answer'
      />
      <TextAnswerFeedback text={textAnswer} />
    </div>
  )
}

function TextAnswerFeedback({ text }: { readonly text: string }) {
  const length = countTextAnswerGraphemes(text)
  const tooLong = length > MAX_TEXT_ANSWER_GRAPHEMES
  return (
    <>
      <span
        className={`block text-right text-xs ${tooLong ? 'text-destructive' : 'text-muted-foreground'}`}
        role={tooLong ? 'alert' : undefined}
      >
        {length}/{MAX_TEXT_ANSWER_GRAPHEMES}
        {tooLong && ' · Maximum length exceeded'}
      </span>
      {!isPersistableTextAnswer(text) && (
        <span role='alert' className='text-destructive block text-xs'>
          Remove unsupported NUL or invalid Unicode characters.
        </span>
      )}
    </>
  )
}

type PlayerGapsQuestion = Extract<
  PlayerQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type PlayerGap = PlayerGapsQuestion['configuration']['gaps'][number]
type GapPromptBlock = PlayerGapsQuestion['prompt']['content'][number]

function GapsQuestionPrompt({
  question,
  questionNumber,
  answers,
  onAnswer,
}: {
  question: PlayerGapsQuestion
  questionNumber: number
  answers: Readonly<Record<string, LearningAnswerValue>>
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
}) {
  const gapAnswers = readAnswerMap(answers, question.questionId)
  const renderParagraph = (paragraph: GapPromptParagraph, key: string) => (
    <p key={key}>
      {paragraph.content.map((node) => {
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
            gapNumber={gapIndex + 1}
            questionNumber={questionNumber}
            value={gapAnswers[node.gapId] ?? ''}
            onChange={(value) =>
              onAnswer(question.questionId, {
                ...gapAnswers,
                [node.gapId]: value,
              })
            }
          />
        )
      })}
    </p>
  )
  return (
    <>
      <legend className='sr-only'>Question {questionNumber}</legend>
      <div className='leading-9 font-medium whitespace-pre-wrap'>
        {question.prompt.content.map((block, blockIndex) => (
          <GapPromptBlockView
            key={`${question.questionId}-prompt-${blockIndex}`}
            block={block}
            blockKey={`${question.questionId}-prompt-${blockIndex}`}
            renderParagraph={renderParagraph}
          />
        ))}
      </div>
    </>
  )
}

function GapPromptBlockView({
  block,
  blockKey,
  renderParagraph,
}: {
  block: GapPromptBlock
  blockKey: string
  renderParagraph: (paragraph: GapPromptParagraph, key: string) => ReactNode
}) {
  if (block.type === 'paragraph') return renderParagraph(block, blockKey)
  const isBulleted = block.type === 'bulletList'
  const List = isBulleted ? 'ul' : 'ol'
  return (
    <List
      className={`list-inside pl-6 ${isBulleted ? 'list-disc' : 'list-decimal'}`}
    >
      {block.content.map((item, itemIndex) => (
        <li key={`${blockKey}-${itemIndex}`}>
          {item.content.map((paragraph, paragraphIndex) =>
            renderParagraph(
              paragraph,
              `${blockKey}-${itemIndex}-${paragraphIndex}`
            )
          )}
        </li>
      ))}
    </List>
  )
}

function GapAnswerField({
  gap,
  gapNumber,
  questionNumber,
  value,
  onChange,
}: {
  gap: PlayerGap
  gapNumber: number
  questionNumber: number
  value: string
  onChange: (value: string) => void
}) {
  const label = `Answer for gap ${gapNumber} in question ${questionNumber}`
  if (gap.mode === GAP_MODE.TEXT) {
    return (
      <span className='mx-1 inline-flex w-36 flex-col align-middle'>
        <Input
          aria-label={label}
          className='h-9'
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <TextAnswerFeedback text={value} />
      </span>
    )
  }
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className='mx-1 inline-flex h-9 w-auto min-w-32 align-middle'
      >
        <SelectValue placeholder='Choose…' />
      </SelectTrigger>
      <SelectContent>
        {gap.options.map((option) => (
          <SelectItem key={option.optionId} value={option.optionId}>
            <LearningFormattedLabel label={option.label} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
