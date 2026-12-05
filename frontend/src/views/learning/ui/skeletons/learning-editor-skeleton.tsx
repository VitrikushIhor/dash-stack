import { Skeleton } from '@/shared/ui/core/skeleton'
import { LearningQuestionSkeleton } from './learning-question-skeleton'

export function LearningEditorSkeleton() {
  return (
    <main
      className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'
      aria-busy='true'
    >
      <span role='status' className='sr-only'>
        Loading test editor…
      </span>
      <div aria-hidden='true' className='space-y-6'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div className='space-y-2'>
            <Skeleton className='h-4 w-36' />
            <Skeleton className='h-9 w-44' />
          </div>
          <div className='flex gap-3'>
            <Skeleton className='h-9 w-24' />
            <Skeleton className='h-9 w-28' />
          </div>
        </div>
        <section className='space-y-4 rounded-xl border p-5'>
          <Skeleton className='h-7 w-36' />
          <Skeleton className='h-4 w-20' />
          <Skeleton className='h-9 w-full' />
          <Skeleton className='h-4 w-28' />
          <Skeleton className='h-24 w-full' />
        </section>
        <LearningQuestionSkeleton />
        <Skeleton className='h-9 w-32' />
      </div>
    </main>
  )
}
