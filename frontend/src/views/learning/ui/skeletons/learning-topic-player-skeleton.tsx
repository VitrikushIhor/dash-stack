import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningTopicPlayerSkeleton() {
  return (
    <main
      aria-label='Loading topic'
      className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'
    >
      <Skeleton className='h-4 w-24' />
      <Skeleton className='h-10 w-3/5' />
      <Skeleton className='h-5 w-full max-w-2xl' />
      <div className='flex gap-3 border-b pb-3'>
        <Skeleton className='h-9 w-28' />
        <Skeleton className='h-9 w-28' />
      </div>
      <Skeleton className='h-28 w-full rounded-xl' />
      <Skeleton className='h-28 w-full rounded-xl' />
    </main>
  )
}
