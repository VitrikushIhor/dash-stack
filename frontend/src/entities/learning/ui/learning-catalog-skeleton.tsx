import { Skeleton } from '@/shared/ui/core/skeleton'

const SKELETON_CARD_COUNT = 6

export function LearningCatalogSkeleton({
  resource,
}: {
  readonly resource: string
}) {
  return (
    <ul
      aria-label={`Loading ${resource}`}
      className='grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4'
      aria-busy='true'
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li key={index} className='bg-card rounded-xl border'>
          <div className='space-y-3 p-5 pb-3'>
            <Skeleton className='h-6 w-3/4' />
            <Skeleton className='h-4 w-full' />
            <Skeleton className='h-4 w-2/3' />
          </div>
          <div className='flex items-center gap-2 px-5 pb-4'>
            <Skeleton className='h-6 w-12 rounded-full' />
            <Skeleton className='h-4 w-16' />
          </div>
          <div className='border-t px-5 py-3'>
            <Skeleton className='h-8 w-24 rounded-md' />
          </div>
        </li>
      ))}
    </ul>
  )
}
