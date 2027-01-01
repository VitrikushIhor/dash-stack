import { Skeleton } from '@/shared/ui/core/skeleton'
import { PARTNER_GRID_CLASS_NAME } from '../model/partner-grid'

const SKELETON_CARD_COUNT = 8

export function PartnerListSkeleton() {
  return (
    <ul
      aria-label='Loading partners'
      aria-busy='true'
      className={PARTNER_GRID_CLASS_NAME}
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li
          key={index}
          className='bg-card flex flex-col gap-3 rounded-xl border p-5'
        >
          <div className='flex items-center gap-3'>
            <Skeleton className='size-12 rounded-full' />
            <div className='space-y-2'>
              <Skeleton className='h-3.5 w-30' />
              <Skeleton className='h-2.5 w-20' />
            </div>
          </div>
          <Skeleton className='h-3.5 w-3/5' />
          <Skeleton className='h-2.5' />
          <Skeleton className='h-2.5 w-4/5' />
          <Skeleton className='h-9' />
        </li>
      ))}
    </ul>
  )
}
