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
  createMatchingPlaceholderValue,
  shuffleMatchingElementsForOpening,
} from '../model/learning-matching-options'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  countTextAnswerGraphemes,
  isPersistableTextAnswer,
  readAnswerValue,
  readGapAnswerValues,
  readMatchingAnswerValues,
} from '../model/learning-text-answer'
import { LearningFormattedLabel } from './learning-label'

const UNANSWERED_MATCHING_PAIR = '__unanswered__'

export function LearningPlayerContent({
  content,
  openingId,
  onAnswer,
  answers,
  disabled,
}: {
  content: PlayerContentModel
  openingId: string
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
              question.kind === 'TEXT'
                ? readAnswerValue(answers, question.questionId)
                : ''
            const textAnswerLength =
              question.kind === 'TEXT'
                ? countTextAnswerGraphemes(textAnswer)
                : 0
            const textAnswerTooLong =
              textAnswerLength > MAX_TEXT_ANSWER_GRAPHEMES
            const textAnswerPersistable = isPersistableTextAnswer(textAnswer)
            const selectedAnswer = answers[question.questionId]
            const gapAnswers =
              question.kind === 'GAPS'
                ? readGapAnswerValues(answers, question.questionId)
                : {}
            const matchingAnswers =
              question.kind === 'MATCHING'
                ? readMatchingAnswerValues(answers, question.questionId)
                : {}
            const unansweredMatchingValue =
              question.kind === 'MATCHING'
                ? createMatchingPlaceholderValue(
                    question.configuration.right.map(
                      ({ elementId }) => elementId
                    ),
                    UNANSWERED_MATCHING_PAIR
                  )
                : UNANSWERED_MATCHING_PAIR
            const renderGapParagraph = (
              paragraph: GapPromptParagraph,
              key: string
            ) => {
              if (question.kind !== 'GAPS') return null
              return (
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
                        questionNumber={number}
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
            }
            return (
              <fieldset
                key={question.questionId}
                className='space-y-3 border-t pt-4'
                disabled={disabled}
              >
                {question.kind === 'GAPS' ? (
                  <>
                    <legend className='sr-only'>Question {number}</legend>
                    <div className='leading-9 font-medium whitespace-pre-wrap'>
                      {question.prompt.content.map((block, blockIndex) => {
                        if (block.type === 'paragraph')
                          return renderGapParagraph(
                            block,
                            `${question.questionId}-prompt-${blockIndex}`
                          )
                        const List = block.type === 'bulletList' ? 'ul' : 'ol'
                        return (
                          <List
                            key={`${question.questionId}-list-${blockIndex}`}
                            className={
                              block.type === 'bulletList'
                                ? 'list-inside list-disc pl-6'
                                : 'list-inside list-decimal pl-6'
                            }
                          >
                            {block.content.map((item, itemIndex) => (
                              <li key={`${blockIndex}-${itemIndex}`}>
                                {item.content.map((paragraph, paragraphIndex) =>
                                  renderGapParagraph(
                                    paragraph,
                                    `${blockIndex}-${itemIndex}-${paragraphIndex}`
                                  )
                                )}
                              </li>
                            ))}
                          </List>
                        )
                      })}
                    </div>
                  </>
                ) : question.kind === 'MATCHING' ? (
                  <>
                    <legend className='font-medium whitespace-pre-wrap'>
                      {number}.{' '}
                      {textFromDocument(question.prompt) || 'Match the pairs'}
                    </legend>
                    <div
                      className='space-y-2'
                      role='group'
                      aria-label={`Matching pairs for question ${number}`}
                    >
                      {question.configuration.left.map((leftElement, index) => {
                        const assignedElsewhere = new Set(
                          Object.entries(matchingAnswers)
                            .filter(
                              ([leftId]) => leftId !== leftElement.elementId
                            )
                            .map(([, rightId]) => rightId)
                        )
                        return (
                          <div
                            key={leftElement.elementId}
                            className='grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center'
                          >
                            <p className='font-normal'>
                              {index + 1}.{' '}
                              <LearningFormattedLabel
                                label={leftElement.label}
                              />
                            </p>
                            <Select
                              value={
                                matchingAnswers[leftElement.elementId] ||
                                unansweredMatchingValue
                              }
                              onValueChange={(rightId) => {
                                const nextAnswers = { ...matchingAnswers }
                                if (rightId === unansweredMatchingValue)
                                  delete nextAnswers[leftElement.elementId]
                                else
                                  nextAnswers[leftElement.elementId] = rightId
                                onAnswer(question.questionId, nextAnswers)
                              }}
                            >
                              <SelectTrigger
                                aria-label={`Match for left item ${index + 1} in question ${number}`}
                                disabled={disabled}
                              >
                                <SelectValue placeholder='Choose a match' />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={unansweredMatchingValue}>
                                  Unanswered
                                </SelectItem>
                                {shuffleMatchingElementsForOpening(
                                  question.configuration.right,
                                  openingId,
                                  question.questionId
                                ).map((rightElement) => (
                                  <SelectItem
                                    key={rightElement.elementId}
                                    value={rightElement.elementId}
                                    disabled={assignedElsewhere.has(
                                      rightElement.elementId
                                    )}
                                  >
                                    <LearningFormattedLabel
                                      label={rightElement.label}
                                    />
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <legend className='font-medium whitespace-pre-wrap'>
                    {number}. {textFromDocument(question.prompt)}
                  </legend>
                )}
                {question.kind === 'SINGLE_CHOICE' ? (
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
                          <LearningFormattedLabel label={option.label} />
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                ) : question.kind === 'MULTIPLE_CHOICE' ? (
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
                            <LearningFormattedLabel label={option.label} />
                          </span>
                        </label>
                      )
                    })}
                  </div>
                ) : question.kind === 'TEXT' ? (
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

function GapAnswerField({
  gap,
  gapNumber,
  questionNumber,
  value,
  onChange,
}: {
  gap: Extract<
    PlayerContentModel['groups'][number]['questions'][number],
    { kind: 'GAPS' }
  >['configuration']['gaps'][number]
  gapNumber: number
  questionNumber: number
  value: string
  onChange: (value: string) => void
}) {
  const label = `Answer for gap ${gapNumber} in question ${questionNumber}`
  if (gap.mode === 'TEXT') {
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
            <LearningFormattedLabel label={option.label} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
