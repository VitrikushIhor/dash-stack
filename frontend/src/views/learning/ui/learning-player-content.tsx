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

export function LearningPlayerContent({
  content,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  answers,
  disabled,
}: {
  content: PlayerContentModel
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
            const selectedAnswer = answers[question.questionId]
            const textAnswer =
              typeof selectedAnswer === 'string' ? selectedAnswer : ''
            const textAnswerLength =
              question.kind === 'TEXT'
                ? tryCountTextAnswerGraphemes(textAnswer)
                : null
            const textAnswerTooLong =
              question.kind === 'TEXT' &&
              textAnswerLength !== null &&
              textAnswerLength > MAX_TEXT_ANSWER_GRAPHEMES
            const gapAnswers =
              question.kind === 'GAPS'
                ? readGapAnswerValues(answers, question.questionId)
                : {}
            const matchingAnswers =
              question.kind === 'MATCHING'
                ? readMatchingAnswerValues(answers, question.questionId)
                : {}
            return (
              <fieldset
                key={question.questionId}
                className='space-y-3 border-t pt-4'
                disabled={disabled}
              >
                {question.kind === 'GAPS' ? (
                  <legend className='sr-only'>Question {number}</legend>
                ) : (
                  <legend className='font-medium whitespace-pre-wrap'>
                    {number}. {textFromDocument(question.prompt)}
                  </legend>
                )}
                {question.kind === 'GAPS' ? (
                  <>
                    <div className='leading-9 font-medium whitespace-pre-wrap'>
                      {question.prompt.content.map(
                        (paragraph, paragraphIndex) => (
                          <p
                            key={`${question.questionId}-prompt-${paragraphIndex}`}
                          >
                            {paragraph.content.map((node) => {
                              if (node.type === 'text') return node.text
                              const gapIndex =
                                question.configuration.gaps.findIndex(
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
                                    onGapChange(
                                      question.questionId,
                                      node.gapId,
                                      value
                                    )
                                  }
                                />
                              )
                            })}
                          </p>
                        )
                      )}
                    </div>
                  </>
                ) : question.kind === 'SINGLE_CHOICE' ? (
                  <RadioGroup
                    aria-label={`Answer for question ${number}`}
                    value={
                      typeof selectedAnswer === 'string' ? selectedAnswer : ''
                    }
                    disabled={disabled}
                    onValueChange={(optionId) =>
                      onChoose(question.questionId, optionId, question.kind)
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
                ) : question.kind === 'MATCHING' ? (
                  <div
                    role='group'
                    aria-label={`Match each item for question ${number}`}
                    className='space-y-3'
                  >
                    <p
                      className='text-muted-foreground text-sm'
                      aria-live='polite'
                    >
                      {Object.keys(matchingAnswers).length} of{' '}
                      {question.configuration.left.length} matches selected
                    </p>
                    {question.configuration.left.map((leftElement) => {
                      const selectedRightId =
                        matchingAnswers[leftElement.elementId]
                      const selectedRightIds = new Set(
                        Object.entries(matchingAnswers)
                          .filter(
                            ([leftId]) => leftId !== leftElement.elementId
                          )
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
                              onMatchingChange(
                                question.questionId,
                                leftElement.elementId,
                                rightId
                              )
                            }
                          >
                            <SelectTrigger
                              aria-label={`Match for ${textFromDocument(leftElement.label)}`}
                              className='w-full sm:w-64'
                            >
                              <SelectValue placeholder='Choose a match…' />
                            </SelectTrigger>
                            <SelectContent>
                              {question.configuration.right.map(
                                (rightElement) => (
                                  <SelectItem
                                    key={rightElement.elementId}
                                    value={rightElement.elementId}
                                    disabled={selectedRightIds.has(
                                      rightElement.elementId
                                    )}
                                  >
                                    {textFromDocument(rightElement.label)}
                                  </SelectItem>
                                )
                              )}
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
                                onMatchingChange(
                                  question.questionId,
                                  leftElement.elementId,
                                  null
                                )
                              }
                            >
                              Clear
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : question.kind === 'MULTIPLE_CHOICE' ? (
                  <div
                    role='group'
                    aria-label={`Select all that apply for question ${number}`}
                    className='space-y-2'
                  >
                    {question.options.map((option, index) => {
                      const selectedOptionIds = Array.isArray(selectedAnswer)
                        ? selectedAnswer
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
                            onCheckedChange={() =>
                              onChoose(
                                question.questionId,
                                option.optionId,
                                question.kind
                              )
                            }
                          />
                          <span className='whitespace-pre-wrap'>
                            {String.fromCharCode(65 + index)}.{' '}
                            {textFromDocument(option.label)}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                ) : (
                  <div className='space-y-1'>
                    <Textarea
                      aria-label={`Text answer for question ${number}`}
                      value={textAnswer}
                      rows={2}
                      onChange={(event) =>
                        onTextChange(question.questionId, event.target.value)
                      }
                      placeholder='Type your answer'
                    />
                    <p
                      className={`text-right text-xs ${textAnswerTooLong ? 'text-destructive' : 'text-muted-foreground'}`}
                      aria-live='polite'
                      aria-atomic='true'
                    >
                      {textAnswerLength === null
                        ? 'This browser cannot validate text answer length. Update your browser to submit this answer.'
                        : `${textAnswerLength}/${MAX_TEXT_ANSWER_GRAPHEMES}${textAnswerTooLong ? ' · Maximum length exceeded' : ''}`}
                    </p>
                    {!isPersistableTextAnswer(textAnswer) && (
                      <p role='alert' className='text-destructive text-xs'>
                        Remove unsupported NUL or invalid Unicode characters.
                      </p>
                    )}
                  </div>
                )}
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
    const graphemeCount = tryCountTextAnswerGraphemes(value)
    return (
      <span className='mx-1 inline-flex flex-col align-middle'>
        <Input
          aria-label={label}
          className='h-9 w-36'
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <span
          className={`text-right text-xs ${graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES ? 'text-destructive' : 'text-muted-foreground'}`}
          aria-live='polite'
          aria-atomic='true'
        >
          {graphemeCount === null
            ? 'Update browser to validate length'
            : `${graphemeCount}/${MAX_TEXT_ANSWER_GRAPHEMES}${graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES ? ' · Maximum length exceeded' : ''}`}
        </span>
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
            {textFromDocument(option.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
