import { type QUESTION_KIND } from '../../model/learning-question-constants'
import { LearningFormattedLabel } from '../learning-formatted-label'
import { AnswerLines } from './answer-lines'
import { type QuestionResult, type ResultQuestion } from './test-result-types'

export function MatchingAnswerResults({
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
