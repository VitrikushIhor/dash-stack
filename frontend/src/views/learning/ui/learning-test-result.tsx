import { Fragment } from 'react'
import {
  type LearningResult,
  renderGapPrompt,
  textFromDocument,
} from '../model/learning-content'
import { LearningFormattedLabel } from './learning-label'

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
            const selectedOption =
              question.kind === 'SINGLE_CHOICE' &&
              answer?.kind === 'SINGLE_CHOICE'
                ? question.options.find(
                    (option) => option.optionId === answer.selectedOptionId
                  )
                : undefined
            const correctOption =
              question.kind === 'SINGLE_CHOICE' &&
              answer?.kind === 'SINGLE_CHOICE'
                ? question.options.find(
                    (option) => option.optionId === answer.correctOptionId
                  )
                : undefined
            const selectedMultipleOptions =
              question.kind === 'MULTIPLE_CHOICE' &&
              answer?.kind === 'MULTIPLE_CHOICE'
                ? question.options.filter((option) =>
                    answer.selectedOptionIds.includes(option.optionId)
                  )
                : []
            const correctMultipleOptions =
              question.kind === 'MULTIPLE_CHOICE' &&
              answer?.kind === 'MULTIPLE_CHOICE'
                ? question.options.filter((option) =>
                    answer.correctOptionIds.includes(option.optionId)
                  )
                : []
            const gapResults =
              question.kind === 'GAPS' && answer?.kind === 'GAPS'
                ? question.configuration.gaps.flatMap((gap) => {
                    const result = answer.gaps.find(
                      (candidate) => candidate.gapId === gap.gapId
                    )
                    return result ? [result] : []
                  })
                : []
            const matchingResults =
              question.kind === 'MATCHING' && answer?.kind === 'MATCHING'
                ? question.configuration.left.flatMap((leftElement) => {
                    const result = answer.pairs.find(
                      (candidate) => candidate.leftId === leftElement.elementId
                    )
                    return result ? [{ leftElement, result }] : []
                  })
                : []
            return (
              <article
                key={question.questionId}
                className='space-y-2 border-t pt-4'
              >
                <h4 className='font-medium whitespace-pre-wrap'>
                  {questionNumbers.get(question.questionId)}.{' '}
                  {question.kind === 'GAPS'
                    ? renderGapPrompt(question.prompt)
                    : question.kind === 'MATCHING' &&
                        !textFromDocument(question.prompt)
                      ? 'Matching pairs'
                      : textFromDocument(question.prompt)}
                </h4>
                {question.kind === 'TEXT' && answer?.kind === 'TEXT' ? (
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
                ) : question.kind === 'SINGLE_CHOICE' &&
                  answer?.kind === 'SINGLE_CHOICE' ? (
                  <>
                    <p
                      className={
                        answer.isCorrect
                          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive whitespace-pre-wrap'
                      }
                    >
                      Your answer:{' '}
                      {selectedOption ? (
                        <LearningFormattedLabel label={selectedOption.label} />
                      ) : (
                        'No answer'
                      )}{' '}
                      · {answer.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className='whitespace-pre-wrap'>
                      Correct answer:{' '}
                      {correctOption ? (
                        <LearningFormattedLabel label={correctOption.label} />
                      ) : (
                        'Unavailable'
                      )}
                    </p>
                  </>
                ) : question.kind === 'MULTIPLE_CHOICE' &&
                  answer?.kind === 'MULTIPLE_CHOICE' ? (
                  <>
                    <p
                      className={
                        answer.isCorrect
                          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive whitespace-pre-wrap'
                      }
                    >
                      Your answers:{' '}
                      {selectedMultipleOptions.length > 0
                        ? selectedMultipleOptions.map((option, index) => (
                            <Fragment key={option.optionId}>
                              {index > 0 && ' · '}
                              <LearningFormattedLabel label={option.label} />
                            </Fragment>
                          ))
                        : 'No answer'}{' '}
                      · {answer.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className='whitespace-pre-wrap'>
                      Correct answers:{' '}
                      {correctMultipleOptions.length > 0
                        ? correctMultipleOptions.map((option, index) => (
                            <Fragment key={option.optionId}>
                              {index > 0 && ' · '}
                              <LearningFormattedLabel label={option.label} />
                            </Fragment>
                          ))
                        : 'Unavailable'}
                    </p>
                  </>
                ) : question.kind === 'GAPS' && answer?.kind === 'GAPS' ? (
                  <div className='space-y-3'>
                    {gapResults.map((gapResult, gapIndex) => {
                      const gapDefinition = question.configuration.gaps.find(
                        (gap) => gap.gapId === gapResult.gapId
                      )
                      const optionLabel = (optionId: string | null) =>
                        gapDefinition?.mode === 'SELECT'
                          ? gapDefinition.options.find(
                              (option) => option.optionId === optionId
                            )
                          : undefined
                      return (
                        <div key={gapResult.gapId} className='border-l-2 pl-3'>
                          {gapResult.mode === 'TEXT' ? (
                            <>
                              <p
                                className={
                                  gapResult.isCorrect
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-destructive'
                                }
                              >
                                Gap {gapIndex + 1}:{' '}
                                {gapResult.text ?? 'No answer'} ·{' '}
                                {gapResult.isCorrect ? 'Correct' : 'Incorrect'}
                              </p>
                              <p className='whitespace-pre-wrap'>
                                Accepted answers:{' '}
                                {gapResult.acceptedAnswers.join(' · ')}
                              </p>
                            </>
                          ) : (
                            <>
                              <p
                                className={
                                  gapResult.isCorrect
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-destructive'
                                }
                              >
                                Gap {gapIndex + 1}:{' '}
                                {optionLabel(gapResult.selectedOptionId) ? (
                                  <LearningFormattedLabel
                                    label={
                                      optionLabel(gapResult.selectedOptionId)!
                                        .label
                                    }
                                  />
                                ) : (
                                  'No answer'
                                )}{' '}
                                ·{' '}
                                {gapResult.isCorrect ? 'Correct' : 'Incorrect'}
                              </p>
                              <p className='whitespace-pre-wrap'>
                                Correct answer:{' '}
                                {optionLabel(gapResult.correctOptionId) ? (
                                  <LearningFormattedLabel
                                    label={
                                      optionLabel(gapResult.correctOptionId)!
                                        .label
                                    }
                                  />
                                ) : (
                                  'Unavailable'
                                )}
                              </p>
                            </>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : question.kind === 'MATCHING' &&
                  answer?.kind === 'MATCHING' ? (
                  <div className='space-y-3'>
                    {matchingResults.map(({ leftElement, result: pair }) => {
                      const labelFor = (elementId: string | null) =>
                        elementId === null
                          ? undefined
                          : question.configuration.right.find(
                              (element) => element.elementId === elementId
                            )?.label
                      const selectedLabel = labelFor(pair.selectedRightId)
                      const correctLabel = labelFor(pair.correctRightId)
                      return (
                        <div key={pair.leftId} className='border-l-2 pl-3'>
                          <p
                            className={
                              pair.isCorrect
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-destructive'
                            }
                          >
                            <LearningFormattedLabel label={leftElement.label} />{' '}
                            →{' '}
                            {selectedLabel ? (
                              <LearningFormattedLabel label={selectedLabel} />
                            ) : (
                              'No answer'
                            )}{' '}
                            · {pair.isCorrect ? 'Correct' : 'Incorrect'}
                          </p>
                          <p className='whitespace-pre-wrap'>
                            Correct match:{' '}
                            {correctLabel ? (
                              <LearningFormattedLabel label={correctLabel} />
                            ) : (
                              'Unavailable'
                            )}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className='text-destructive'>Answer result unavailable.</p>
                )}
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
