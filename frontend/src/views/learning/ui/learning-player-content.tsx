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
import { GAP_MODE, QUESTION_KIND } from '../model/learning-question-constants'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  readAnswerValue,
  readGapAnswerValues,
} from '../model/learning-text-answer'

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
          {group.questions.map((question, questionIndex) => {
            const number =
              content.groups
                .slice(0, groupIndex)
                .reduce(
                  (total, previous) => total + previous.questions.length,
                  0
                ) +
              questionIndex +
              1
            const textAnswer =
              question.kind === QUESTION_KIND.TEXT
                ? readAnswerValue(answers, question.questionId)
                : ''
            const textAnswerLength =
              question.kind === QUESTION_KIND.TEXT
                ? countTextAnswerGraphemes(textAnswer)
                : 0
            const textAnswerTooLong =
              textAnswerLength > MAX_TEXT_ANSWER_GRAPHEMES
            const textAnswerPersistable = isPersistableTextAnswer(textAnswer)
            const selectedAnswer = answers[question.questionId]
            return (
              <fieldset
                key={question.questionId}
                className='space-y-3 border-t pt-4'
                disabled={disabled}
              >
                {question.kind === QUESTION_KIND.GAPS ? (
                  <GapsQuestionPrompt
                    question={question}
                    questionNumber={number}
                    answers={answers}
                    onAnswer={onAnswer}
                  />
                ) : (
                  <legend className='font-medium whitespace-pre-wrap'>
                    {number}. {textFromDocument(question.prompt)}
                  </legend>
                )}
                {question.kind === QUESTION_KIND.SINGLE_CHOICE ? (
                  <RadioGroup
                    aria-label={`Answer for question ${number}`}
                    value={
                      typeof selectedAnswer === 'string' ? selectedAnswer : ''
                    }
                    disabled={disabled}
                    onValueChange={(optionId) =>
                      onAnswer(question.questionId, optionId)
                    }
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
                          {String.fromCharCode(65 + index)}.{' '}
                          {textFromDocument(option.label)}
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                ) : question.kind === QUESTION_KIND.MULTIPLE_CHOICE ? (
                  <div
                    role='group'
                    aria-label={`Select all that apply for question ${number}`}
                    className='space-y-2'
                  >
                    {question.options.map((option, index) => {
                      const selected = answers[question.questionId]
                      const selectedOptionIds = Array.isArray(selected)
                        ? selected
                        : []
                      return (
                        <label
                          key={option.optionId}
                          htmlFor={`answer-${question.questionId}-${option.optionId}`}
                          className='hover:bg-accent/50 flex cursor-pointer items-start gap-3 rounded-md border p-3'
                        >
                          <Checkbox
                            id={`answer-${question.questionId}-${option.optionId}`}
                            className='mt-1'
                            checked={selectedOptionIds.includes(
                              option.optionId
                            )}
                            disabled={disabled}
                            onCheckedChange={(checked) => {
                              const next = new Set(selectedOptionIds)
                              if (checked === true) next.add(option.optionId)
                              else next.delete(option.optionId)
                              onAnswer(question.questionId, [...next])
                            }}
                          />
                          <span className='whitespace-pre-wrap'>
                            {String.fromCharCode(65 + index)}.{' '}
                            {textFromDocument(option.label)}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                ) : question.kind === QUESTION_KIND.TEXT ? (
                  <div className='space-y-1'>
                    <Textarea
                      aria-label={`Text answer for question ${number}`}
                      value={textAnswer}
                      rows={2}
                      onChange={(event) =>
                        onAnswer(question.questionId, event.target.value)
                      }
                      placeholder='Type your answer'
                    />
                    <p
                      className={`text-right text-xs ${textAnswerTooLong ? 'text-destructive' : 'text-muted-foreground'}`}
                      role={textAnswerTooLong ? 'alert' : undefined}
                    >
                      {textAnswerLength}/{MAX_TEXT_ANSWER_GRAPHEMES}
                      {textAnswerTooLong && ' · Maximum length exceeded'}
                    </p>
                    {!textAnswerPersistable && (
                      <p role='alert' className='text-destructive text-xs'>
                        Remove unsupported NUL or invalid Unicode characters.
                      </p>
                    )}
                  </div>
                ) : null}
              </fieldset>
            )
          })}
        </section>
      ))}
    </div>
  )
}

type PlayerQuestion = PlayerContentModel['groups'][number]['questions'][number]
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
  const gapAnswers = readGapAnswerValues(answers, question.questionId)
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
      <Input
        aria-label={label}
        className='mx-1 inline-flex h-9 w-36 align-middle'
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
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
            {textFromDocument(option.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
