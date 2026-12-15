import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningResultSkeleton() {
  return (
    <main
      className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'
      aria-busy='true'
    >
      <output className='sr-only'>Loading learning result…</output>
      <div aria-hidden='true' className='space-y-6'>
        <Skeleton className='h-9 w-64 max-w-full' />
        <section className='bg-card flex items-center gap-5 rounded-xl border p-5'>
          <Skeleton className='size-24 rounded-full' />
          <div className='space-y-3'>
            <Skeleton className='h-4 w-24' />
            <Skeleton className='h-9 w-44' />
            <Skeleton className='h-4 w-52' />
          </div>
        </section>
        {Array.from({ length: 2 }, (_, index) => (
          <section
            key={index}
            className='bg-card space-y-3 rounded-xl border p-5'
          >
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
