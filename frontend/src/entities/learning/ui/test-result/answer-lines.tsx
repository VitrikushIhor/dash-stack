import { type ReactNode } from 'react'

export function AnswerLines({
  isCorrect,
  answerLabel,
  answerText,
  correctLabel,
  correctText,
  separator = ':',
}: {
  isCorrect: boolean
  separator?: string
  answerLabel: ReactNode
  answerText: ReactNode
  correctLabel: string
  correctText: ReactNode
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
        {answerLabel}
        {separator} {answerText} · {isCorrect ? 'Correct' : 'Incorrect'}
      </p>
      <p className='whitespace-pre-wrap'>
        {correctLabel}: {correctText}
      </p>
    </>
  )
}
