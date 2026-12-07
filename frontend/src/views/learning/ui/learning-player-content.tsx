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

type LearningPlayerContentProps = LearningPlayerHandlers & {
  content: PlayerContentModel
  answers: Readonly<Record<string, LearningAnswerValue>>
  disabled: boolean
}

export function LearningPlayerContent({
  content,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  answers,
  disabled,
}: LearningPlayerContentProps) {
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

type PlayerQuestion = PlayerContentModel['groups'][number]['questions'][number]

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
  const selectedAnswer = answers[question.questionId]
  const textAnswer = typeof selectedAnswer === 'string' ? selectedAnswer : ''
  const textAnswerLength =
    question.kind === 'TEXT' ? tryCountTextAnswerGraphemes(textAnswer) : null
  const gapAnswers =
    question.kind === 'GAPS'
      ? readGapAnswerValues(answers, question.questionId)
      : {}
  const matchingAnswers =
    question.kind === 'MATCHING'
      ? readMatchingAnswerValues(answers, question.questionId)
      : {}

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
        selectedAnswer={selectedAnswer}
        textAnswer={textAnswer}
        textAnswerLength={textAnswerLength}
        gapAnswers={gapAnswers}
        matchingAnswers={matchingAnswers}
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
  selectedAnswer,
  textAnswer,
  textAnswerLength,
  gapAnswers,
  matchingAnswers,
  onChoose,
  onTextChange,
  onGapChange,
  onMatchingChange,
  disabled,
}: LearningPlayerHandlers & {
  question: PlayerQuestion
  questionNumber: number
  selectedAnswer: LearningAnswerValue | undefined
  textAnswer: string
  textAnswerLength: number | null
  gapAnswers: Readonly<Record<string, string>>
  matchingAnswers: Readonly<Record<string, string>>
  disabled: boolean
}) {
  switch (question.kind) {
    case 'GAPS':
      return (
        <GapQuestionAnswer
          question={question}
          questionNumber={questionNumber}
          answers={gapAnswers}
          onChange={onGapChange}
        />
      )
    case 'SINGLE_CHOICE':
      return (
        <SingleChoiceAnswer
          question={question}
          questionNumber={questionNumber}
          selectedAnswer={selectedAnswer}
          onChoose={onChoose}
          disabled={disabled}
        />
      )
    case 'MULTIPLE_CHOICE':
      return (
        <MultipleChoiceAnswer
          question={question}
          selectedAnswer={selectedAnswer}
          onChoose={onChoose}
          disabled={disabled}
        />
      )
    case 'TEXT':
      return (
        <TextQuestionAnswer
          question={question}
          questionNumber={questionNumber}
          value={textAnswer}
          graphemeCount={textAnswerLength}
          onChange={onTextChange}
        />
      )
    case 'MATCHING':
      return (
        <MatchingQuestionAnswer
          question={question}
          questionNumber={questionNumber}
          selected={matchingAnswers}
          disabled={disabled}
          onChange={onMatchingChange}
        />
      )
  }
}

function GapQuestionAnswer({
  question,
  questionNumber,
  answers,
  onChange,
}: {
  question: Extract<PlayerQuestion, { kind: 'GAPS' }>
  questionNumber: number
  answers: Readonly<Record<string, string>>
  onChange: (questionId: string, gapId: string, value: string) => void
}) {
  return (
    <div className='leading-9 font-medium whitespace-pre-wrap'>
      {question.prompt.content.map((paragraph, paragraphIndex) => (
        <p key={`${question.questionId}-prompt-${paragraphIndex}`}>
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
                value={answers[node.gapId] ?? ''}
                onChange={(value) =>
                  onChange(question.questionId, node.gapId, value)
                }
              />
            )
          })}
        </p>
      ))}
    </div>
  )
}

function SingleChoiceAnswer({
  question,
  questionNumber,
  selectedAnswer,
  onChoose,
  disabled,
}: {
  question: Extract<PlayerQuestion, { kind: 'SINGLE_CHOICE' }>
  questionNumber: number
  selectedAnswer: LearningAnswerValue | undefined
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
  disabled: boolean
}) {
  return (
    <RadioGroup
      aria-label={`Answer for question ${questionNumber}`}
      value={typeof selectedAnswer === 'string' ? selectedAnswer : ''}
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
            {String.fromCharCode(65 + index)}. {textFromDocument(option.label)}
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}

function MultipleChoiceAnswer({
  question,
  selectedAnswer,
  onChoose,
  disabled,
}: {
  question: Extract<PlayerQuestion, { kind: 'MULTIPLE_CHOICE' }>
  selectedAnswer: LearningAnswerValue | undefined
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
  disabled: boolean
}) {
  const selectedOptionIds = Array.isArray(selectedAnswer) ? selectedAnswer : []
  return (
    <fieldset className='space-y-2'>
      <legend className='sr-only'>Select all that apply</legend>
      <div>
        {question.options.map((option, index) => (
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
              onCheckedChange={() =>
                onChoose(question.questionId, option.optionId, question.kind)
              }
            />
            <span className='whitespace-pre-wrap'>
              {String.fromCharCode(65 + index)}.{' '}
              {textFromDocument(option.label)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function TextQuestionAnswer({
  question,
  questionNumber,
  value,
  graphemeCount,
  onChange,
}: {
  question: Extract<PlayerQuestion, { kind: 'TEXT' }>
  questionNumber: number
  value: string
  graphemeCount: number | null
  onChange: (questionId: string, value: string) => void
}) {
  const tooLong =
    graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES
  return (
    <div className='space-y-1'>
      <Textarea
        aria-label={`Text answer for question ${questionNumber}`}
        value={value}
        rows={2}
        onChange={(event) => onChange(question.questionId, event.target.value)}
        placeholder='Type your answer'
      />
      <p
        className={`text-right text-xs ${tooLong ? 'text-destructive' : 'text-muted-foreground'}`}
        aria-live='polite'
        aria-atomic='true'
      >
        {graphemeCount === null
          ? 'This browser cannot validate text answer length. Update your browser to submit this answer.'
          : `${graphemeCount}/${MAX_TEXT_ANSWER_GRAPHEMES}${tooLong ? ' · Maximum length exceeded' : ''}`}
      </p>
      {!isPersistableTextAnswer(value) && (
        <p role='alert' className='text-destructive text-xs'>
          Remove unsupported NUL or invalid Unicode characters.
        </p>
      )}
    </div>
  )
}

function MatchingQuestionAnswer({
  question,
  questionNumber,
  selected,
  disabled,
  onChange,
}: {
  question: Extract<
    PlayerContentModel['groups'][number]['questions'][number],
    { kind: 'MATCHING' }
  >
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
