import { Skeleton } from '@/shared/ui/core/skeleton'

export function LearningTopicEditorSkeleton() {
  return (
    <>
      <output aria-live='polite' className='sr-only'>
        Loading topic editor…
      </output>
      <main
        className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'
        aria-busy='true'
      >
        <div aria-hidden='true' className='space-y-6'>
          <div className='flex items-center justify-between gap-4'>
            <div className='space-y-2'>
              <Skeleton className='h-4 w-36' />
              <Skeleton className='h-9 w-48' />
            </div>
            <Skeleton className='h-9 w-36' />
          </div>
          <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start'>
            <div className='space-y-6'>
              <section className='space-y-4 rounded-xl border p-5'>
                <Skeleton className='h-7 w-40' />
                <Skeleton className='h-4 w-24' />
                <Skeleton className='h-9 w-full' />
                <Skeleton className='h-4 w-32' />
                <Skeleton className='h-24 w-full' />
              </section>
              <section className='space-y-4 rounded-xl border p-5'>
                <Skeleton className='h-7 w-48' />
                <Skeleton className='h-32 w-full' />
                <Skeleton className='h-32 w-full' />
              </section>
            </div>
            <Skeleton className='h-64 w-full rounded-xl' />
          </div>
        </div>
      </main>
    </>
  )
}
