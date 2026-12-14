import { QUESTION_KIND } from '../../model/learning-question-constants'
import { AnswerLines } from './answer-lines'
import { GapAnswerResults } from './gap-answer-results'
import { MatchingAnswerResults } from './matching-answer-results'
import { OptionLabels } from './option-labels'
import { LABEL_SEPARATOR, typedAnswerText } from './test-result-text'
import { type QuestionResult, type ResultQuestion } from './test-result-types'

export function QuestionAnswerResult({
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
