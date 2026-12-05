import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningCreateSkeleton() {
  return (
    <main
      className='mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6'
      aria-busy='true'
    >
      <span role='status' className='sr-only'>
        Loading test creation…
      </span>
      <div aria-hidden='true' className='space-y-5'>
        <Skeleton className='h-4 w-32' />
        <Skeleton className='h-9 w-52' />
        <div className='space-y-2'>
          <Skeleton className='h-4 w-full max-w-xl' />
          <Skeleton className='h-4 w-3/4' />
        </div>
        <Skeleton className='h-9 w-32' />
      </div>
    </main>
  )
}
