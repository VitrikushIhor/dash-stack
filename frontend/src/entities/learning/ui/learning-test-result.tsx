import { Fragment, type ReactNode } from 'react'
import {
  type LearningResult,
  renderGapPrompt,
  textFromDocument,
} from '../model/learning-content'
import { type LearningDocument } from '../model/learning-content.schema'
import {
  GAP_MODE,
  MATCHING_DEFAULT_PROMPT,
  QUESTION_KIND,
} from '../model/learning-question-constants'
import { LearningFormattedLabel } from './learning-formatted-label'

const LABEL_SEPARATOR = ' · '

export function LearningTestResult({ result }: { result: LearningResult }) {
  const percentage = result.score.percentage
  const questions = new Map(
    result.questions.map((question) => [question.questionId, question])
  )
  const questionNumbers = new Map(
    result.content.groups
      .flatMap((group) => group.questions)
      .map((question, index) => [question.questionId, index + 1])
  )
  return (
    <section className='space-y-5' aria-labelledby='result-heading'>
      <header className='rounded-xl border p-5'>
        <p className='text-muted-foreground text-sm'>Your result</p>
        <h2 id='result-heading' className='mt-1 text-3xl font-semibold'>
          {result.score.earnedPoints} / {result.score.maxPoints} points
        </h2>
        <p className='mt-1 text-lg'>{percentage}%</p>
        <p className='text-muted-foreground mt-2 text-sm'>
          Available until {new Date(result.expiresAt).toLocaleString()}
        </p>
      </header>
      {result.content.groups.map((group) => (
        <section
          key={group.groupId}
          className='space-y-4 rounded-xl border p-5'
        >
          <h3 className='text-xl font-semibold'>
            {group.title || 'Questions'}
          </h3>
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
          {group.questions.map((question) => {
            const answer = questions.get(question.questionId)
            return (
              <article
                key={question.questionId}
                className='space-y-2 border-t pt-4'
              >
                <h4 className='font-medium whitespace-pre-wrap'>
                  {questionNumbers.get(question.questionId)}.{' '}
                  {resultPromptText(question)}
                </h4>
                <QuestionAnswerResult question={question} answer={answer} />
                {answer?.explanation &&
                  textFromDocument(answer.explanation) && (
                    <p className='bg-muted rounded-md p-3 text-sm whitespace-pre-wrap'>
                      Explanation: {textFromDocument(answer.explanation)}
                    </p>
                  )}
              </article>
            )
          })}
        </section>
      ))}
    </section>
  )
}

type ResultQuestion =
  LearningResult['content']['groups'][number]['questions'][number]
type QuestionResult = LearningResult['questions'][number]

function QuestionAnswerResult({
  question,
  answer,
}: {
  question: ResultQuestion
  answer: QuestionResult | undefined
}) {
  if (
    question.kind === QUESTION_KIND.TEXT &&
    answer?.kind === QUESTION_KIND.TEXT
  )
    return (
      <AnswerLines
        isCorrect={answer.isCorrect}
        answerLabel='Your answer'
        answerText={typedAnswerText(answer.text)}
        correctLabel='Correct answers'
        correctText={answer.acceptedAnswers.join(LABEL_SEPARATOR)}
      />
    )

  if (
    question.kind === QUESTION_KIND.SINGLE_CHOICE &&
    answer?.kind === QUESTION_KIND.SINGLE_CHOICE
  ) {
    return (
      <AnswerLines
        isCorrect={answer.isCorrect}
        answerLabel='Your answer'
        answerText={
          <OptionLabels
            options={question.options}
            optionIds={[answer.selectedOptionId]}
            fallback='No answer'
          />
        }
        correctLabel='Correct answer'
        correctText={
          <OptionLabels
            options={question.options}
            optionIds={[answer.correctOptionId]}
            fallback='Unavailable'
          />
        }
      />
    )
  }

  if (
    question.kind === QUESTION_KIND.MULTIPLE_CHOICE &&
    answer?.kind === QUESTION_KIND.MULTIPLE_CHOICE
  ) {
    return (
      <AnswerLines
        isCorrect={answer.isCorrect}
        answerLabel='Your answers'
        answerText={
          <OptionLabels
            options={question.options}
            optionIds={answer.selectedOptionIds}
            fallback='No answer'
          />
        }
        correctLabel='Correct answers'
        correctText={
          <OptionLabels
            options={question.options}
            optionIds={answer.correctOptionIds}
            fallback='Unavailable'
          />
        }
      />
    )
  }

  if (
    question.kind === QUESTION_KIND.GAPS &&
    answer?.kind === QUESTION_KIND.GAPS
  )
    return <GapAnswerResults question={question} answer={answer} />

  if (
    question.kind === QUESTION_KIND.MATCHING &&
    answer?.kind === QUESTION_KIND.MATCHING
  )
    return <MatchingAnswerResults question={question} answer={answer} />

  return <p className='text-destructive'>Answer result unavailable.</p>
}

function resultPromptText(question: ResultQuestion): string {
  if (question.kind === QUESTION_KIND.GAPS)
    return renderGapPrompt(question.prompt)
  const text = textFromDocument(question.prompt)
  return question.kind === QUESTION_KIND.MATCHING && !text
    ? MATCHING_DEFAULT_PROMPT
    : text
}

function MatchingAnswerResults({
  question,
  answer,
}: {
  question: Extract<ResultQuestion, { kind: typeof QUESTION_KIND.MATCHING }>
  answer: Extract<QuestionResult, { kind: typeof QUESTION_KIND.MATCHING }>
}) {
  const pairsByLeftId = new Map(answer.pairs.map((pair) => [pair.leftId, pair]))
  const rightLabelOf = (elementId: string | null, fallback: string) => {
    const label = question.configuration.right.find(
      (element) => element.elementId === elementId
    )?.label
    return label ? <LearningFormattedLabel label={label} /> : fallback
  }
  return (
    <div className='space-y-3'>
      {question.configuration.left.map((leftElement) => {
        const pair = pairsByLeftId.get(leftElement.elementId)
        if (!pair) return null
        return (
          <div key={pair.leftId} className='border-l-2 pl-3'>
            <AnswerLines
              isCorrect={pair.isCorrect}
              answerLabel={<LearningFormattedLabel label={leftElement.label} />}
              separator=' →'
              answerText={rightLabelOf(pair.selectedRightId, 'No answer')}
              correctLabel='Correct match'
              correctText={rightLabelOf(pair.correctRightId, 'Unavailable')}
            />
          </div>
        )
      })}
    </div>
  )
}

type GapsResultQuestion = Extract<
  ResultQuestion,
  { kind: typeof QUESTION_KIND.GAPS }
>
type GapsQuestionResult = Extract<
  QuestionResult,
  { kind: typeof QUESTION_KIND.GAPS }
>

function GapAnswerResults({
  question,
  answer,
}: {
  question: GapsResultQuestion
  answer: GapsQuestionResult
}) {
  const resultsByGapId = new Map(answer.gaps.map((gap) => [gap.gapId, gap]))
  return (
    <div className='space-y-3'>
      {question.configuration.gaps.map((gap, index) => {
        const result = resultsByGapId.get(gap.gapId)
        if (!result) return null
        const answerLabel = `Gap ${index + 1}`
        if (result.mode === GAP_MODE.TEXT)
          return (
            <div key={gap.gapId} className='border-l-2 pl-3'>
              <AnswerLines
                isCorrect={result.isCorrect}
                answerLabel={answerLabel}
                answerText={typedAnswerText(result.text)}
                correctLabel='Accepted answers'
                correctText={result.acceptedAnswers.join(LABEL_SEPARATOR)}
              />
            </div>
          )
        const options = gap.mode === GAP_MODE.SELECT ? gap.options : []
        return (
          <div key={gap.gapId} className='border-l-2 pl-3'>
            <AnswerLines
              isCorrect={result.isCorrect}
              answerLabel={answerLabel}
              answerText={
                <OptionLabels
                  options={options}
                  optionIds={[result.selectedOptionId]}
                  fallback='No answer'
                />
              }
              correctLabel='Correct answer'
              correctText={
                <OptionLabels
                  options={options}
                  optionIds={[result.correctOptionId]}
                  fallback='Unavailable'
                />
              }
            />
          </div>
        )
      })}
    </div>
  )
}

function AnswerLines({
  isCorrect,
  answerLabel,
  answerText,
  correctLabel,
  correctText,
  separator = ':',
}: {
  isCorrect: boolean
  separator?: string
  answerLabel: ReactNode
  answerText: ReactNode
  correctLabel: string
  correctText: ReactNode
}) {
  return (
    <>
      <p
        className={
          isCorrect
            ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
            : 'text-destructive whitespace-pre-wrap'
        }
      >
        {answerLabel}
        {separator} {answerText} · {isCorrect ? 'Correct' : 'Incorrect'}
      </p>
      <p className='whitespace-pre-wrap'>
        {correctLabel}: {correctText}
      </p>
    </>
  )
}

function typedAnswerText(text: string | null): string {
  return text?.trim() ? text : 'No answer'
}

function OptionLabels({
  options,
  optionIds,
  fallback,
}: {
  options: readonly { optionId: string; label: LearningDocument }[]
  optionIds: readonly (string | null)[]
  fallback: string
}) {
  const selected = options.filter((option) =>
    optionIds.includes(option.optionId)
  )
  if (selected.length === 0) return fallback
  return selected.map((option, index) => (
    <Fragment key={option.optionId}>
      {index > 0 && LABEL_SEPARATOR}
      <LearningFormattedLabel label={option.label} />
    </Fragment>
  ))
}
