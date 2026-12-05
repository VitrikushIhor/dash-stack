import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningResultSkeleton() {
  return (
    <main
      className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'
      aria-busy='true'
    >
      <span role='status' className='sr-only'>
        Loading learning result…
      </span>
      <div aria-hidden='true' className='space-y-6'>
        <Skeleton className='h-9 w-64 max-w-full' />
        <section className='space-y-3 rounded-xl border p-5'>
          <Skeleton className='h-4 w-24' />
          <Skeleton className='h-9 w-44' />
          <Skeleton className='h-6 w-20' />
          <Skeleton className='h-4 w-52' />
        </section>
        {Array.from({ length: 2 }, (_, index) => (
          <section key={index} className='space-y-3 rounded-xl border p-5'>
            <Skeleton className='h-6 w-3/4' />
            <Skeleton className='h-4 w-1/2' />
            <Skeleton className='h-4 w-2/3' />
            <Skeleton className='h-16 w-full' />
          </section>
        ))}
      </div>
    </main>
  )
}
