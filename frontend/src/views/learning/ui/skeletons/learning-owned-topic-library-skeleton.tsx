import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningOwnedTopicLibrarySkeleton() {
  return (
    <main
      className='mx-auto max-w-6xl space-y-7 px-4 py-8 sm:px-6'
      aria-busy='true'
    >
      <p role='status' className='sr-only'>
        Loading your topics…
      </p>
      <div aria-hidden='true' className='space-y-3'>
        <Skeleton className='h-4 w-28' />
        <Skeleton className='h-9 w-44' />
        <Skeleton className='h-5 w-80 max-w-full' />
      </div>
      <div aria-hidden='true' className='grid gap-4 md:grid-cols-2'>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className='space-y-4 rounded-xl border p-5'>
            <Skeleton className='h-6 w-56 max-w-full' />
            <Skeleton className='h-4 w-full' />
            <Skeleton className='h-8 w-48 max-w-full' />
            <Skeleton className='h-9 w-28' />
          </div>
        ))}
      </div>
    </main>
  )
}
