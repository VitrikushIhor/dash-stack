import type { ReactNode } from 'react'
import {
  type LearningDocument,
  type LearningPlayerContent,
  type LearningResult,
  textFromDocument,
} from '../model/learning-content'

type PlayerQuestion =
  LearningPlayerContent['groups'][number]['questions'][number]
type QuestionResult = LearningResult['questions'][number]

export function LearningTestResult({ result }: { result: LearningResult }) {
  const questionNumbers = new Map(
    result.content.groups
      .flatMap((group) => group.questions)
      .map((question, index) => [question.questionId, index + 1])
  )
  const answers = new Map(
    result.questions.map((answer) => [answer.questionId, answer])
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
          <LearningGroupResultMaterial
            instruction={textFromDocument(group.instruction)}
            material={textFromDocument(group.material)}
          />
          {group.questions.map((question) => (
            <LearningQuestionResult
              key={question.questionId}
              question={question}
              questionNumber={questionNumbers.get(question.questionId) ?? 0}
              answer={answers.get(question.questionId)}
            />
          ))}
        </section>
      ))}
    </section>
  )
}

function LearningGroupResultMaterial({
  instruction,
  material,
}: {
  instruction: string
  material: string
}) {
  return (
    <>
      {instruction && (
        <p className='text-sm whitespace-pre-wrap'>{instruction}</p>
      )}
      {material && (
        <div className='bg-muted/50 rounded-lg p-4 whitespace-pre-wrap'>
          {material}
        </div>
      )}
    </>
  )
}

function LearningQuestionResult({
  question,
  questionNumber,
  answer,
}: {
  question: PlayerQuestion
  questionNumber: number
  answer: QuestionResult | undefined
}) {
  return (
    <article className='space-y-2 border-t pt-4'>
      <h4 className='font-medium whitespace-pre-wrap'>
        {questionNumber}. {getQuestionPrompt(question)}
      </h4>
      <QuestionAnswerResult question={question} answer={answer} />
      {answer?.explanation && textFromDocument(answer.explanation) && (
        <p className='bg-muted rounded-md p-3 text-sm whitespace-pre-wrap'>
          Explanation: {textFromDocument(answer.explanation)}
        </p>
      )}
    </article>
  )
}

function getQuestionPrompt(question: PlayerQuestion): string {
  if (question.kind !== 'GAPS') return textFromDocument(question.prompt)
  return question.prompt.content
    .map((paragraph) =>
      paragraph.content
        .map((node) => (node.type === 'text' ? node.text : '_____'))
        .join('')
    )
    .join('\n')
}

function QuestionAnswerResult({
  question,
  answer,
}: {
  question: PlayerQuestion
  answer: QuestionResult | undefined
}) {
  if (!answer || question.kind !== answer.kind)
    return <p className='text-destructive'>Answer result unavailable.</p>

  switch (question.kind) {
    case 'SINGLE_CHOICE':
      return answer.kind === 'SINGLE_CHOICE' ? (
        <ChoiceQuestionResult question={question} answer={answer} />
      ) : (
        <UnavailableAnswerResult />
      )
    case 'MULTIPLE_CHOICE':
      return answer.kind === 'MULTIPLE_CHOICE' ? (
        <MultipleChoiceQuestionResult question={question} answer={answer} />
      ) : (
        <UnavailableAnswerResult />
      )
    case 'TEXT':
      return answer.kind === 'TEXT' ? (
        <TextQuestionResult answer={answer} />
      ) : (
        <UnavailableAnswerResult />
      )
    case 'GAPS':
      return answer.kind === 'GAPS' ? (
        <GapQuestionResult question={question} answer={answer} />
      ) : (
        <UnavailableAnswerResult />
      )
    case 'MATCHING':
      return answer.kind === 'MATCHING' ? (
        <MatchingQuestionResult question={question} answer={answer} />
      ) : (
        <UnavailableAnswerResult />
      )
  }
}

function UnavailableAnswerResult() {
  return <p className='text-destructive'>Answer result unavailable.</p>
}

function ChoiceQuestionResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'SINGLE_CHOICE' }>
  answer: Extract<QuestionResult, { kind: 'SINGLE_CHOICE' }>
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

function MultipleChoiceQuestionResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'MULTIPLE_CHOICE' }>
  answer: Extract<QuestionResult, { kind: 'MULTIPLE_CHOICE' }>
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
        Your answers: {formatLabels(selected.map((option) => option.label))}
      </AnswerStatus>
      <p className='whitespace-pre-wrap'>
        Correct answers:{' '}
        {formatLabels(
          correct.map((option) => option.label),
          'Unavailable'
        )}
      </p>
    </>
  )
}

function TextQuestionResult({
  answer,
}: {
  answer: Extract<QuestionResult, { kind: 'TEXT' }>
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

function GapQuestionResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'GAPS' }>
  answer: Extract<QuestionResult, { kind: 'GAPS' }>
}) {
  return (
    <div className='space-y-3'>
      {question.configuration.gaps.map((gap, index) => {
        const gapAnswer = answer.gaps.find(
          (candidate) => candidate.gapId === gap.gapId
        )
        return gapAnswer ? (
          <GapAnswerResult
            key={gap.gapId}
            gap={gap}
            answer={gapAnswer}
            number={index + 1}
          />
        ) : null
      })}
    </div>
  )
}

function GapAnswerResult({
  gap,
  answer,
  number,
}: {
  gap: Extract<
    PlayerQuestion,
    { kind: 'GAPS' }
  >['configuration']['gaps'][number]
  answer: Extract<QuestionResult, { kind: 'GAPS' }>['gaps'][number]
  number: number
}) {
  if (answer.mode === 'TEXT') {
    return (
      <div className='border-l-2 pl-3'>
        <AnswerStatus isCorrect={answer.isCorrect}>
          Gap {number}: {answer.text ?? 'No answer'}
        </AnswerStatus>
        <p className='whitespace-pre-wrap'>
          Accepted answers: {answer.acceptedAnswers.join(' · ')}
        </p>
      </div>
    )
  }

  const options = gap.mode === 'SELECT' ? gap.options : []
  const selected = options.find(
    (option) => option.optionId === answer.selectedOptionId
  )
  const correct = options.find(
    (option) => option.optionId === answer.correctOptionId
  )
  return (
    <div className='border-l-2 pl-3'>
      <AnswerStatus isCorrect={answer.isCorrect}>
        Gap {number}:{' '}
        {selected ? textFromDocument(selected.label) : 'No answer'}
      </AnswerStatus>
      <p className='whitespace-pre-wrap'>
        Correct answer:{' '}
        {correct ? textFromDocument(correct.label) : 'Unavailable'}
      </p>
    </div>
  )
}

function MatchingQuestionResult({
  question,
  answer,
}: {
  question: Extract<PlayerQuestion, { kind: 'MATCHING' }>
  answer: Extract<QuestionResult, { kind: 'MATCHING' }>
}) {
  const pairsByLeftId = new Map(
    answer.pairs.map((pair) => [pair.leftId, pair] as const)
  )
  const rightById = new Map(
    question.configuration.right.map(
      (element) => [element.elementId, element] as const
    )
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

function formatLabels(
  labels: readonly LearningDocument[],
  emptyLabel = 'No answer'
): string {
  return labels.map(textFromDocument).join(' · ') || emptyLabel
}
