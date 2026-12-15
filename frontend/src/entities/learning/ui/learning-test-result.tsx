import { type ReactNode } from 'react'
import {
  type LearningResult,
  textFromDocument,
} from '../model/learning-content'
import { LearningPointsPill } from './learning-points-pill'
import { LearningScoreRing } from './learning-score-ring'
import { QuestionAnswerResult } from './test-result/question-answer-result'
import { resultPromptText } from './test-result/test-result-text'

export function LearningTestResult({
  result,
  actions,
}: {
  result: LearningResult
  actions?: ReactNode
}) {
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
      <header className='bg-card flex flex-wrap items-center gap-5 rounded-xl border p-5'>
        <LearningScoreRing percentage={percentage} />
        <div className='min-w-0 flex-1'>
          <p className='text-muted-foreground text-sm'>Your result</p>
          <h2 id='result-heading' className='mt-1 text-3xl font-semibold'>
            {result.score.earnedPoints} / {result.score.maxPoints} points
          </h2>
          <p className='text-muted-foreground mt-2 text-sm'>
            Available until {new Date(result.expiresAt).toLocaleString()}
          </p>
        </div>
        {actions && <div className='flex flex-wrap gap-2'>{actions}</div>}
      </header>
      {result.content.groups.map((group) => (
        <section key={group.groupId} className='space-y-4'>
          <h3 className='text-xl font-semibold'>
            {group.title || 'Questions'}
          </h3>
          {textFromDocument(group.instruction) && (
            <p className='text-sm whitespace-pre-wrap'>
              {textFromDocument(group.instruction)}
            </p>
          )}
          {textFromDocument(group.material) && (
            <div className='bg-card rounded-xl border p-4 whitespace-pre-wrap'>
              {textFromDocument(group.material)}
            </div>
          )}
          {group.questions.map((question) => {
            const answer = questions.get(question.questionId)
            return (
              <article
                key={question.questionId}
                className='bg-card space-y-2 rounded-xl border p-5'
              >
                <div className='flex items-start justify-between gap-3'>
                  <h4 className='font-semibold whitespace-pre-wrap'>
                    {questionNumbers.get(question.questionId)}.{' '}
                    {resultPromptText(question)}
                  </h4>
                  {answer && (
                    <LearningPointsPill
                      earned={answer.earnedPoints}
                      max={answer.maxPoints}
                    />
                  )}
                </div>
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
