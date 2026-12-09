import {
  type LearningResult,
  textFromDocument,
} from '../model/learning-content'

type LearningResultGroup = LearningResult['content']['groups'][number]
type LearningResultQuestion = LearningResultGroup['questions'][number]
type LearningQuestionAnswer = LearningResult['questions'][number]
type LearningOption = Extract<
  LearningResultQuestion,
  { kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' }
>['options'][number]

export function LearningTestResult({ result }: { result: LearningResult }) {
  const answers = new Map(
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
        <LearningResultGroupView
          key={group.groupId}
          group={group}
          answers={answers}
          questionNumbers={questionNumbers}
        />
      ))}
    </section>
  )
}

function LearningResultGroupView({
  group,
  answers,
  questionNumbers,
}: {
  group: LearningResultGroup
  answers: ReadonlyMap<string, LearningQuestionAnswer>
  questionNumbers: ReadonlyMap<string, number>
}) {
  return (
    <section className='space-y-4 rounded-xl border p-5'>
      <h3 className='text-xl font-semibold'>{group.title || 'Questions'}</h3>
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
      {group.questions.map((question) => (
        <LearningQuestionResult
          key={question.questionId}
          question={question}
          answer={answers.get(question.questionId)}
          number={questionNumbers.get(question.questionId)}
        />
      ))}
    </section>
  )
}

function LearningQuestionResult({
  question,
  answer,
  number,
}: {
  question: LearningResultQuestion
  answer: LearningQuestionAnswer | undefined
  number: number | undefined
}) {
  return (
    <article className='space-y-2 border-t pt-4'>
      <h4 className='font-medium whitespace-pre-wrap'>
        {number}. {textFromDocument(question.prompt)}
      </h4>
      <LearningAnswerFeedback question={question} answer={answer} />
      {answer?.explanation && textFromDocument(answer.explanation) && (
        <p className='bg-muted rounded-md p-3 text-sm whitespace-pre-wrap'>
          Explanation: {textFromDocument(answer.explanation)}
        </p>
      )}
    </article>
  )
}

function LearningAnswerFeedback({
  question,
  answer,
}: {
  question: LearningResultQuestion
  answer: LearningQuestionAnswer | undefined
}) {
  if (question.kind === 'SINGLE_CHOICE') {
    if (answer?.kind !== 'SINGLE_CHOICE') return <UnavailableAnswer />

    const selectedOptionIds =
      answer.selectedOptionId === null ? [] : [answer.selectedOptionId]
    const selectedLabels = getOptionLabels(question.options, selectedOptionIds)
    const correctLabels = getOptionLabels(question.options, [
      answer.correctOptionId,
    ])
    return (
      <AnswerFeedbackLines
        answerLabel='Your answer:'
        correctLabel='Correct answer:'
        selectedLabels={selectedLabels}
        correctLabels={correctLabels}
        isCorrect={answer.isCorrect}
      />
    )
  }

  if (question.kind === 'TEXT') {
    if (answer?.kind !== 'TEXT') return <UnavailableAnswer />
    return (
      <>
        <p
          className={
            answer.isCorrect
              ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
              : 'text-destructive whitespace-pre-wrap'
          }
        >
          Your answer: {answer.text ?? 'No answer'} ·{' '}
          {answer.isCorrect ? 'Correct' : 'Incorrect'}
        </p>
        <p className='whitespace-pre-wrap'>
          Correct answers: {answer.acceptedAnswers.join(' · ')}
        </p>
      </>
    )
  }

  if (answer?.kind !== 'MULTIPLE_CHOICE') return <UnavailableAnswer />
  const selectedLabels = getOptionLabels(
    question.options,
    answer.selectedOptionIds
  )
  const correctLabels = getOptionLabels(
    question.options,
    answer.correctOptionIds
  )
  return (
    <AnswerFeedbackLines
      answerLabel='Your answers:'
      correctLabel='Correct answers:'
      selectedLabels={selectedLabels}
      correctLabels={correctLabels}
      isCorrect={answer.isCorrect}
    />
  )
}

function AnswerFeedbackLines({
  answerLabel,
  correctLabel,
  selectedLabels,
  correctLabels,
  isCorrect,
}: {
  answerLabel: string
  correctLabel: string
  selectedLabels: readonly string[]
  correctLabels: readonly string[]
  isCorrect: boolean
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
        {answerLabel} {selectedLabels.join(' · ') || 'No answer'} ·{' '}
        {isCorrect ? 'Correct' : 'Incorrect'}
      </p>
      <p className='whitespace-pre-wrap'>
        {correctLabel} {correctLabels.join(' · ') || 'Unavailable'}
      </p>
    </>
  )
}

function UnavailableAnswer() {
  return <p className='text-destructive'>Answer result unavailable.</p>
}

function getOptionLabels(
  options: readonly LearningOption[],
  optionIds: readonly string[]
): string[] {
  const selectedIds = new Set(optionIds)
  return options
    .filter((option) => selectedIds.has(option.optionId))
    .map((option) => textFromDocument(option.label))
}
