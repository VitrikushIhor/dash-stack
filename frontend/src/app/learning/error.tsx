'use client'

import { ErrorFallback } from '@/shared/ui/error-state'

export default function LearningError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className='mx-auto max-w-4xl px-4 py-8 sm:px-6'>
      <ErrorFallback
        title='Learning page unavailable'
        message='An unexpected error occurred while opening this page. Please try again.'
        reset={reset}
      />
    </main>
  )
}
