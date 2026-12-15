import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningQuestionSkeleton() {
  return (
    <section className='bg-card space-y-4 rounded-xl border p-5'>
      <Skeleton className='h-6 w-40' />
      <Skeleton className='h-4 w-full max-w-lg' />
      <Skeleton className='h-20 w-full' />
      <div className='space-y-3'>
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className='flex items-center gap-3 rounded-md border-2 px-4 py-3'
          >
            <Skeleton className='size-4 shrink-0 rounded-full' />
            <Skeleton className='h-4 w-2/3' />
          </div>
        ))}
      </div>
    </section>
  )
}
