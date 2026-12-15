import { LearningErrorState } from '@/entities/learning'

export function LearningPageError({
  title,
  message,
  reset,
}: {
  title: string
  message: string
  reset?: () => void
}) {
  return (
    <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
      <LearningErrorState title={title} message={message} reset={reset} />
    </main>
  )
}
