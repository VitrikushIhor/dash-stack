import {
  type LearningResult,
  textFromDocument,
} from '../model/learning-content'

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
            const singleAnswer =
              answer?.kind === 'SINGLE_CHOICE' ? answer : undefined
            const multipleChoiceAnswer =
              answer?.kind === 'MULTIPLE_CHOICE' ? answer : undefined
            const textAnswer = answer?.kind === 'TEXT' ? answer : undefined
            const gapAnswer = answer?.kind === 'GAPS' ? answer : undefined
            const matchingAnswer =
              answer?.kind === 'MATCHING' ? answer : undefined
            const selected =
              question.kind === 'SINGLE_CHOICE' && singleAnswer
                ? question.options.find(
                    (option) =>
                      option.optionId === singleAnswer.selectedOptionId
                  )
                : undefined
            const correct =
              question.kind === 'SINGLE_CHOICE' && singleAnswer
                ? question.options.find(
                    (option) => option.optionId === singleAnswer.correctOptionId
                  )
                : undefined
            const selectedMultiple =
              question.kind === 'MULTIPLE_CHOICE' && multipleChoiceAnswer
                ? question.options.filter((option) =>
                    multipleChoiceAnswer.selectedOptionIds.includes(
                      option.optionId
                    )
                  )
                : []
            const correctMultiple =
              question.kind === 'MULTIPLE_CHOICE' && multipleChoiceAnswer
                ? question.options.filter((option) =>
                    multipleChoiceAnswer.correctOptionIds.includes(
                      option.optionId
                    )
                  )
                : []
            const gapResults =
              question.kind === 'GAPS' && gapAnswer
                ? question.configuration.gaps.flatMap((gap) => {
                    const result = gapAnswer.gaps.find(
                      (candidate) => candidate.gapId === gap.gapId
                    )
                    return result ? [{ gap, result }] : []
                  })
                : []
            const matchingPairResults =
              question.kind === 'MATCHING' && matchingAnswer
                ? question.configuration.left.flatMap((leftElement) => {
                    const pair = matchingAnswer.pairs.find(
                      (candidate) => candidate.leftId === leftElement.elementId
                    )
                    if (!pair) return []
                    const selectedRight =
                      pair.selectedRightId === null
                        ? undefined
                        : question.configuration.right.find(
                            ({ elementId }) =>
                              elementId === pair.selectedRightId
                          )
                    const correctRight = question.configuration.right.find(
                      ({ elementId }) => elementId === pair.correctRightId
                    )
                    return [{ leftElement, pair, selectedRight, correctRight }]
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
                    ? question.prompt.content
                        .map((paragraph) =>
                          paragraph.content
                            .map((node) =>
                              node.type === 'text' ? node.text : '_____'
                            )
                            .join('')
                        )
                        .join('\n')
                    : textFromDocument(question.prompt)}
                </h4>
                {question.kind === 'SINGLE_CHOICE' && singleAnswer ? (
                  <>
                    <p
                      className={
                        singleAnswer.isCorrect
                          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive whitespace-pre-wrap'
                      }
                    >
                      Your answer:{' '}
                      {selected
                        ? textFromDocument(selected.label)
                        : 'No answer'}{' '}
                      · {singleAnswer.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className='whitespace-pre-wrap'>
                      Correct answer:{' '}
                      {correct
                        ? textFromDocument(correct.label)
                        : 'Unavailable'}
                    </p>
                  </>
                ) : question.kind === 'MULTIPLE_CHOICE' &&
                  multipleChoiceAnswer ? (
                  <>
                    <p
                      className={
                        multipleChoiceAnswer.isCorrect
                          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive whitespace-pre-wrap'
                      }
                    >
                      Your answers:{' '}
                      {selectedMultiple.length > 0
                        ? selectedMultiple
                            .map((option) => textFromDocument(option.label))
                            .join(' · ')
                        : 'No answer'}{' '}
                      ·{' '}
                      {multipleChoiceAnswer.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className='whitespace-pre-wrap'>
                      Correct answers:{' '}
                      {correctMultiple
                        .map((option) => textFromDocument(option.label))
                        .join(' · ') || 'Unavailable'}
                    </p>
                  </>
                ) : question.kind === 'TEXT' && textAnswer ? (
                  <>
                    <p
                      className={
                        textAnswer.isCorrect
                          ? 'whitespace-pre-wrap text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive whitespace-pre-wrap'
                      }
                    >
                      Your answer: {textAnswer.text ?? 'No answer'} ·{' '}
                      {textAnswer.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className='whitespace-pre-wrap'>
                      Correct answers: {textAnswer.acceptedAnswers.join(' · ')}
                    </p>
                  </>
                ) : question.kind === 'GAPS' && gapAnswer ? (
                  <div className='space-y-3'>
                    {gapResults.map(({ gap, result }, gapIndex) => {
                      const optionLabel = (optionId: string | null) =>
                        gap.mode === 'SELECT'
                          ? gap.options.find(
                              (option) => option.optionId === optionId
                            )
                          : undefined
                      const selectedOption =
                        result.mode === 'SELECT'
                          ? optionLabel(result.selectedOptionId)
                          : undefined
                      const correctOption =
                        result.mode === 'SELECT'
                          ? optionLabel(result.correctOptionId)
                          : undefined
                      return (
                        <div key={gap.gapId} className='border-l-2 pl-3'>
                          {result.mode === 'TEXT' ? (
                            <>
                              <p
                                className={
                                  result.isCorrect
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-destructive'
                                }
                              >
                                Gap {gapIndex + 1}: {result.text ?? 'No answer'}{' '}
                                · {result.isCorrect ? 'Correct' : 'Incorrect'}
                              </p>
                              <p className='whitespace-pre-wrap'>
                                Accepted answers:{' '}
                                {result.acceptedAnswers.join(' · ')}
                              </p>
                            </>
                          ) : (
                            <>
                              <p
                                className={
                                  result.isCorrect
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-destructive'
                                }
                              >
                                Gap {gapIndex + 1}:{' '}
                                {selectedOption
                                  ? textFromDocument(selectedOption.label)
                                  : 'No answer'}{' '}
                                · {result.isCorrect ? 'Correct' : 'Incorrect'}
                              </p>
                              <p className='whitespace-pre-wrap'>
                                Correct answer:{' '}
                                {correctOption
                                  ? textFromDocument(correctOption.label)
                                  : 'Unavailable'}
                              </p>
                            </>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : question.kind === 'MATCHING' && matchingAnswer ? (
                  <div className='space-y-3'>
                    {matchingPairResults.map(
                      ({ leftElement, pair, selectedRight, correctRight }) => (
                        <div
                          key={pair.leftId}
                          className='space-y-1 border-l-2 pl-3'
                        >
                          <p
                            className={
                              pair.isCorrect
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-destructive'
                            }
                          >
                            {textFromDocument(leftElement.label)} →{' '}
                            {selectedRight
                              ? textFromDocument(selectedRight.label)
                              : 'No match'}{' '}
                            · {pair.isCorrect ? 'Correct' : 'Incorrect'}
                          </p>
                          <p className='whitespace-pre-wrap'>
                            Correct match:{' '}
                            {correctRight
                              ? textFromDocument(correctRight.label)
                              : 'Unavailable'}
                          </p>
                        </div>
                      )
                    )}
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
