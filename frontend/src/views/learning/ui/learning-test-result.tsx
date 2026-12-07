import type { ReactNode } from 'react'
import {
  type LearningResult,
  textFromDocument,
} from '../model/learning-content'

type PlayerQuestion =
  LearningResult['content']['groups'][number]['questions'][number]
type SubmittedQuestion = LearningResult['questions'][number]

export function LearningTestResult({ result }: { result: LearningResult }) {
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
        <p className='mt-1 text-lg'>{result.score.percentage}%</p>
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
            return (
              <QuestionResultCard
                key={question.questionId}
                question={question}
                answer={questions.get(question.questionId)}
                number={questionNumbers.get(question.questionId) ?? 0}
              />
            )
          })}
        </section>
      ))}
    </section>
  )
}

function QuestionResultCard({
  question,
  answer,
  number,
}: {
  question: PlayerQuestion
  answer: SubmittedQuestion | undefined
  number: number
}) {
  const prompt =
    question.kind === 'GAPS'
      ? question.prompt.content
          .map((paragraph) =>
            paragraph.content
              .map((node) => (node.type === 'text' ? node.text : '_____'))
              .join('')
          )
          .join('\n')
      : textFromDocument(question.prompt)

  return (
    <article className='space-y-2 border-t pt-4'>
      <h4 className='font-medium whitespace-pre-wrap'>
        {number}. {prompt}
      </h4>
      <QuestionFeedback question={question} answer={answer} />
      {answer?.explanation && textFromDocument(answer.explanation) && (
        <p className='bg-muted rounded-md p-3 text-sm whitespace-pre-wrap'>
          Explanation: {textFromDocument(answer.explanation)}
        </p>
      )}
    </article>
  )
}

function QuestionFeedback({
  question,
  answer,
}: {
  question: PlayerQuestion
  answer: SubmittedQuestion | undefined
}) {
  if (!answer || question.kind !== answer.kind) return <UnavailableResult />
  switch (question.kind) {
    case 'SINGLE_CHOICE':
      return answer.kind === 'SINGLE_CHOICE' ? (
        <SingleChoiceResult question={question} answer={answer} />
      ) : (
        <UnavailableResult />
      )
    case 'MULTIPLE_CHOICE':
      return answer.kind === 'MULTIPLE_CHOICE' ? (
        <MultipleChoiceResult question={question} answer={answer} />
      ) : (
        <UnavailableResult />
      )
    case 'TEXT':
      return answer.kind === 'TEXT' ? (
        <TextResult answer={answer} />
      ) : (
        <UnavailableResult />
      )
    case 'GAPS':
      return answer.kind === 'GAPS' ? (
        <GapsResult question={question} answer={answer} />
      ) : (
        <UnavailableResult />
      )
    case 'MATCHING':
      return answer.kind === 'MATCHING' ? (
        <MatchingResult question={question} answer={answer} />
      ) : (
        <UnavailableResult />
      )
  }
}

function SingleChoiceResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'SINGLE_CHOICE' }>
  answer: Extract<SubmittedQuestion, { kind: 'SINGLE_CHOICE' }>
}) {
  const selected = question.options.find(
    (option) => option.optionId === answer.selectedOptionId
  )
  const correct = question.options.find(
    (option) => option.optionId === answer.correctOptionId
  )
  return (
    <>
      <AnswerStatus isCorrect={answer.isCorrect}>
        Your answer: {selected ? textFromDocument(selected.label) : 'No answer'}
      </AnswerStatus>
      <p className='whitespace-pre-wrap'>
        Correct answer:{' '}
        {correct ? textFromDocument(correct.label) : 'Unavailable'}
      </p>
    </>
  )
}

function MultipleChoiceResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'MULTIPLE_CHOICE' }>
  answer: Extract<SubmittedQuestion, { kind: 'MULTIPLE_CHOICE' }>
}) {
  const selected = question.options.filter((option) =>
    answer.selectedOptionIds.includes(option.optionId)
  )
  const correct = question.options.filter((option) =>
    answer.correctOptionIds.includes(option.optionId)
  )
  return (
    <>
      <AnswerStatus isCorrect={answer.isCorrect}>
        Your answers:{' '}
        {selected.map((option) => textFromDocument(option.label)).join(' · ') ||
          'No answer'}
      </AnswerStatus>
      <p className='whitespace-pre-wrap'>
        Correct answers:{' '}
        {correct.map((option) => textFromDocument(option.label)).join(' · ') ||
          'Unavailable'}
      </p>
    </>
  )
}

function TextResult({
  answer,
}: {
  answer: Extract<SubmittedQuestion, { kind: 'TEXT' }>
}) {
  return (
    <>
      <AnswerStatus isCorrect={answer.isCorrect}>
        Your answer: {answer.text ?? 'No answer'}
      </AnswerStatus>
      <p className='whitespace-pre-wrap'>
        Correct answers: {answer.acceptedAnswers.join(' · ')}
      </p>
    </>
  )
}

function GapsResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'GAPS' }>
  answer: Extract<SubmittedQuestion, { kind: 'GAPS' }>
}) {
  return (
    <div className='space-y-3'>
      {question.configuration.gaps.map((gap, gapIndex) => {
        const result = answer.gaps.find(
          (candidate) => candidate.gapId === gap.gapId
        )
        if (!result) return null
        if (result.mode === 'TEXT') {
          return (
            <div key={gap.gapId} className='border-l-2 pl-3'>
              <AnswerStatus isCorrect={result.isCorrect}>
                Gap {gapIndex + 1}: {result.text ?? 'No answer'}
              </AnswerStatus>
              <p className='whitespace-pre-wrap'>
                Accepted answers: {result.acceptedAnswers.join(' · ')}
              </p>
            </div>
          )
        }
        const selected =
          gap.mode === 'SELECT'
            ? gap.options.find(
                (option) => option.optionId === result.selectedOptionId
              )
            : undefined
        const correct =
          gap.mode === 'SELECT'
            ? gap.options.find(
                (option) => option.optionId === result.correctOptionId
              )
            : undefined
        return (
          <div key={gap.gapId} className='border-l-2 pl-3'>
            <AnswerStatus isCorrect={result.isCorrect}>
              Gap {gapIndex + 1}:{' '}
              {selected ? textFromDocument(selected.label) : 'No answer'}
            </AnswerStatus>
            <p className='whitespace-pre-wrap'>
              Correct answer:{' '}
              {correct ? textFromDocument(correct.label) : 'Unavailable'}
            </p>
          </div>
        )
      })}
    </div>
  )
}

function MatchingResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'MATCHING' }>
  answer: Extract<SubmittedQuestion, { kind: 'MATCHING' }>
}) {
  const pairsByLeftId = new Map(answer.pairs.map((pair) => [pair.leftId, pair]))
  const rightById = new Map(
    question.configuration.right.map((element) => [element.elementId, element])
  )
  return (
    <div className='space-y-3'>
      {question.configuration.left.map((leftElement) => {
        const pair = pairsByLeftId.get(leftElement.elementId)
        if (!pair) return null
        const selectedRight = pair.selectedRightId
          ? rightById.get(pair.selectedRightId)
          : undefined
        const correctRight = rightById.get(pair.correctRightId)
        return (
          <div key={pair.leftId} className='space-y-1 border-l-2 pl-3'>
            <AnswerStatus isCorrect={pair.isCorrect}>
              {textFromDocument(leftElement.label)} →{' '}
              {selectedRight
                ? textFromDocument(selectedRight.label)
                : 'No match'}
            </AnswerStatus>
            <p className='whitespace-pre-wrap'>
              Correct match:{' '}
              {correctRight
                ? textFromDocument(correctRight.label)
                : 'Unavailable'}
            </p>
          </div>
        )
      })}
    </div>
  )
}

function AnswerStatus({
  isCorrect,
  children,
}: {
  isCorrect: boolean
  children: ReactNode
}) {
  return (
    <p
      className={
        isCorrect
          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
          : 'text-destructive whitespace-pre-wrap'
      }
    >
      {children} · {isCorrect ? 'Correct' : 'Incorrect'}
    </p>
  )
}

function UnavailableResult() {
  return <p className='text-destructive'>Answer result unavailable.</p>
}
