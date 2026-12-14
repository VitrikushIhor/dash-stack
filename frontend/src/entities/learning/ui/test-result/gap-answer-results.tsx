import { GAP_MODE } from '../../model/learning-question-constants'
import { AnswerLines } from './answer-lines'
import { OptionLabels } from './option-labels'
import { LABEL_SEPARATOR, typedAnswerText } from './test-result-text'
import {
  type GapsQuestionResult,
  type GapsResultQuestion,
} from './test-result-types'

export function GapAnswerResults({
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
