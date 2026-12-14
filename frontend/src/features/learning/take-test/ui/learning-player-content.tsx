import {
  type LearningAnswerValue,
  type LearningPlayerContent as PlayerContentModel,
  textFromDocument,
} from '@/entities/learning'
import { questionNumberOf } from './player-content/player-content-helpers'
import { PlayerQuestionFieldset } from './player-content/player-question-fieldset'

export function LearningPlayerContent({
  content,
  onAnswer,
  answers,
  disabled,
}: {
  content: PlayerContentModel
  onAnswer: (questionId: string, answer: LearningAnswerValue) => void
  answers: Readonly<Record<string, LearningAnswerValue>>
  disabled: boolean
}) {
  return (
    <div className='space-y-5'>
      {content.groups.map((group, groupIndex) => (
        <section
          key={group.groupId}
          className='space-y-4 rounded-xl border p-5'
        >
          {group.title && (
            <h2 className='text-xl font-semibold'>{group.title}</h2>
          )}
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
          {group.questions.map((question, questionIndex) => (
            <PlayerQuestionFieldset
              key={question.questionId}
              question={question}
              number={questionNumberOf(content, groupIndex, questionIndex)}
              answers={answers}
              onAnswer={onAnswer}
              disabled={disabled}
            />
          ))}
        </section>
      ))}
    </div>
  )
}
