import { Skeleton } from '@/shared/ui/core/skeleton'
import { LearningCatalogSkeleton } from './learning-catalog-skeleton'

export function LearningCatalogPageSkeleton({
  resource,
}: {
  readonly resource: string
}) {
  return (
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <div aria-hidden='true' className='space-y-2.5'>
        <Skeleton className='h-4 w-20' />
        <Skeleton className='h-9 w-48' />
        <Skeleton className='h-5 w-full max-w-md' />
      </div>
      <LearningCatalogSkeleton resource={resource} />
    </main>
  )
}
