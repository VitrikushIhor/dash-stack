import { Skeleton } from '@/shared/ui/core/skeleton'
import { LearningQuestionSkeleton } from './learning-question-skeleton'

export function LearningPlayerSkeleton() {
  return (
    <main
      className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'
      aria-busy='true'
    >
      <span role='status' className='sr-only'>
        Loading learning test…
      </span>
      <div aria-hidden='true' className='space-y-6'>
        <div className='space-y-3'>
          <Skeleton className='h-4 w-28' />
          <Skeleton className='h-9 w-64 max-w-full' />
          <Skeleton className='h-4 w-full max-w-lg' />
        </div>
        <LearningQuestionSkeleton />
        <Skeleton className='h-9 w-32' />
      </div>
    </main>
  )
}
