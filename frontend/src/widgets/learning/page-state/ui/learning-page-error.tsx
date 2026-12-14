import { ErrorFallback } from '@/shared/ui/error-state'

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
    <main className='mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6'>
      <ErrorFallback title={title} message={message} reset={reset} />
    </main>
  )
}
