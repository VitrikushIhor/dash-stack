import { Checkbox } from '@/shared/ui/core/checkbox'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningPlayerContent as PlayerContentModel,
  textFromDocument,
} from '../model/learning-content'
import {
  MAX_TEXT_ANSWER_GRAPHEMES,
  isPersistableTextAnswer,
  tryCountTextAnswerGraphemes,
} from '../model/learning-text-answer'

type PlayerQuestion = PlayerContentModel['groups'][number]['questions'][number]
type PlayerAnswer = string | readonly string[] | undefined

export function LearningPlayerContent({
  content,
  onChoose,
  onTextChange,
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
  answers: Readonly<Record<string, string | readonly string[]>>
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
            <LearningPlayerQuestion
              key={question.questionId}
              question={question}
              number={getQuestionNumber(content, groupIndex, questionIndex)}
              answer={answers[question.questionId]}
              onChoose={onChoose}
              onTextChange={onTextChange}
              disabled={disabled}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

function LearningPlayerQuestion({
  question,
  number,
  answer,
  onChoose,
  onTextChange,
  disabled,
}: {
  question: PlayerQuestion
  number: number
  answer: PlayerAnswer
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
  onTextChange: (questionId: string, value: string) => void
  disabled: boolean
}) {
  return (
    <fieldset
      className='space-y-3 border-t pt-4'
      disabled={disabled}
      data-question-kind={question.kind}
    >
      <legend className='font-medium whitespace-pre-wrap'>
        {number}. {textFromDocument(question.prompt)}
      </legend>
      {question.kind === 'SINGLE_CHOICE' && (
        <SingleChoiceAnswers
          question={question}
          answer={answer}
          number={number}
          disabled={disabled}
          onChoose={onChoose}
        />
      )}
      {question.kind === 'MULTIPLE_CHOICE' && (
        <MultipleChoiceAnswers
          question={question}
          answer={answer}
          number={number}
          disabled={disabled}
          onChoose={onChoose}
        />
      )}
      {question.kind === 'TEXT' && (
        <TextAnswerInput
          questionId={question.questionId}
          number={number}
          answer={answer}
          onChange={onTextChange}
        />
      )}
    </fieldset>
  )
}

function SingleChoiceAnswers({
  question,
  answer,
  number,
  disabled,
  onChoose,
}: {
  question: Extract<PlayerQuestion, { kind: 'SINGLE_CHOICE' }>
  answer: PlayerAnswer
  number: number
  disabled: boolean
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
}) {
  return (
    <RadioGroup
      aria-label={`Answer for question ${number}`}
      value={typeof answer === 'string' ? answer : ''}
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
            {String.fromCodePoint(65 + index)}. {textFromDocument(option.label)}
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}

function MultipleChoiceAnswers({
  question,
  answer,
  number,
  disabled,
  onChoose,
}: {
  question: Extract<PlayerQuestion, { kind: 'MULTIPLE_CHOICE' }>
  answer: PlayerAnswer
  number: number
  disabled: boolean
  onChoose: (
    questionId: string,
    optionId: string,
    kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  ) => void
}) {
  const selectedOptionIds = getSelectedOptionIds(answer)
  return (
    <fieldset className='space-y-2' disabled={disabled}>
      <legend className='sr-only'>
        Select all that apply for question {number}
      </legend>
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
            {String.fromCodePoint(65 + index)}. {textFromDocument(option.label)}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

function TextAnswerInput({
  questionId,
  number,
  answer,
  onChange,
}: {
  questionId: string
  number: number
  answer: PlayerAnswer
  onChange: (questionId: string, value: string) => void
}) {
  const value = typeof answer === 'string' ? answer : ''
  const graphemeCount = tryCountTextAnswerGraphemes(value)
  const isTooLong =
    graphemeCount !== null && graphemeCount > MAX_TEXT_ANSWER_GRAPHEMES
  const counterText = getTextAnswerCounter(graphemeCount, isTooLong)
  return (
    <div className='space-y-1'>
      <Textarea
        aria-label={`Text answer for question ${number}`}
        value={value}
        rows={2}
        onChange={(event) => onChange(questionId, event.target.value)}
        placeholder='Type your answer'
      />
      <p
        className={`text-right text-xs ${isTooLong ? 'text-destructive' : 'text-muted-foreground'}`}
        aria-live='polite'
        aria-atomic='true'
      >
        {counterText}
      </p>
      {!isPersistableTextAnswer(value) && (
        <p role='alert' className='text-destructive text-xs'>
          Remove unsupported NUL or invalid Unicode characters.
        </p>
      )}
    </div>
  )
}

function getQuestionNumber(
  content: PlayerContentModel,
  groupIndex: number,
  questionIndex: number
): number {
  const previousQuestionCount = content.groups
    .slice(0, groupIndex)
    .reduce((total, group) => total + group.questions.length, 0)
  return previousQuestionCount + questionIndex + 1
}

function getSelectedOptionIds(answer: PlayerAnswer): readonly string[] {
  if (typeof answer === 'string' || answer === undefined) return []
  return answer
}

function getTextAnswerCounter(
  graphemeCount: number | null,
  isTooLong: boolean
): string {
  if (graphemeCount === null) {
    return 'This browser cannot validate text answer length. Update your browser to submit this answer.'
  }
  const overflowText = isTooLong ? ' · Maximum length exceeded' : ''
  return `${graphemeCount}/${MAX_TEXT_ANSWER_GRAPHEMES}${overflowText}`
}
