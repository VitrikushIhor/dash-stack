import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningTopicCreateSkeleton() {
  return (
    <main
      className='mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6'
      aria-busy='true'
    >
      <span role='status' className='sr-only'>
        Loading topic creation…
      </span>
      <div aria-hidden='true' className='space-y-4'>
        <Skeleton className='h-4 w-36' />
        <Skeleton className='h-9 w-52' />
        <Skeleton className='h-5 w-full max-w-2xl' />
        <Skeleton className='h-10 w-32' />
      </div>
    </main>
  )
}
