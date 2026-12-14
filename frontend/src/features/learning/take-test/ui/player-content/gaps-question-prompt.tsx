import {
  type GapPromptParagraph,
  type LearningAnswerValue,
  readAnswerMap,
} from '@/entities/learning'
import { GapAnswerField } from './gap-answer-field'
import { GapPromptBlockView } from './gap-prompt-block-view'
import { type PlayerGapsQuestion } from './player-content-types'

export function GapsQuestionPrompt({
  question,
  questionNumber,
  answers,
  onAnswer,
}: {
  question: PlayerGapsQuestion
  questionNumber: number
  answers: Readonly<Record<string, LearningAnswerValue>>
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
}) {
  const gapAnswers = readAnswerMap(answers, question.questionId)
  const renderParagraph = (paragraph: GapPromptParagraph, key: string) => (
    <p key={key}>
      {paragraph.content.map((node) => {
        if (node.type === 'text') return node.text
        const gapIndex = question.configuration.gaps.findIndex(
          (gap) => gap.gapId === node.gapId
        )
        const gap = question.configuration.gaps[gapIndex]
        if (!gap) return null
        return (
          <GapAnswerField
            key={node.gapId}
            gap={gap}
            gapNumber={gapIndex + 1}
            questionNumber={questionNumber}
            value={gapAnswers[node.gapId] ?? ''}
            onChange={(value) =>
              onAnswer(question.questionId, {
                ...gapAnswers,
                [node.gapId]: value,
              })
            }
          />
        )
      })}
    </p>
  )
  return (
    <>
      <legend className='sr-only'>Question {questionNumber}</legend>
      <div className='leading-9 font-medium whitespace-pre-wrap'>
        {question.prompt.content.map((block, blockIndex) => (
          <GapPromptBlockView
            key={`${question.questionId}-prompt-${blockIndex}`}
            block={block}
            blockKey={`${question.questionId}-prompt-${blockIndex}`}
            renderParagraph={renderParagraph}
          />
        ))}
      </div>
    </>
  )
}
