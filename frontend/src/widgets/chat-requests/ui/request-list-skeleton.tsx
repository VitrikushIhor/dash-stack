import { Skeleton } from '@/shared/ui/core/skeleton'

const SKELETON_CARD_COUNT = 3

export function RequestListSkeleton() {
  return (
    <ul
      aria-label='Loading requests'
      aria-busy='true'
      className='flex flex-col gap-3'
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li key={index} className='bg-card flex gap-4 rounded-xl border p-5'>
          <Skeleton className='size-12 shrink-0 rounded-full' />
          <div className='flex-1 space-y-3'>
            <Skeleton className='h-4 w-2/5' />
            <Skeleton className='h-3 w-4/5' />
            <Skeleton className='h-9 w-48' />
          </div>
        </li>
      ))}
    </ul>
  )
}
