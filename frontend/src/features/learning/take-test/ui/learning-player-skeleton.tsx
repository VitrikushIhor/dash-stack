import { Skeleton } from '@/shared/ui/core/skeleton'
import { LearningQuestionSkeleton } from '@/entities/learning'

export function LearningPlayerSkeleton() {
  return (
    <main
      className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'
      aria-busy='true'
    >
      <output className='sr-only'>Loading learning test…</output>
      <div aria-hidden='true' className='space-y-6'>
        <div className='space-y-3'>
          <Skeleton className='h-4 w-28' />
          <Skeleton className='h-9 w-64 max-w-full' />
          <Skeleton className='h-4 w-full max-w-lg' />
        </div>
        <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start'>
          <LearningQuestionSkeleton />
          <Skeleton className='h-40 w-full rounded-xl' />
        </div>
      </div>
    </main>
  )
}
