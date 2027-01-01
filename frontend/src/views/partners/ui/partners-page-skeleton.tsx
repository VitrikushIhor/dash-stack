import { Skeleton } from '@/shared/ui/core/skeleton'
import { PartnersLayout } from './partners-layout'

export function PartnersPageSkeleton() {
  return (
    <PartnersLayout>
      <div className='bg-card flex flex-col gap-4 rounded-xl border p-5 shadow-xs'>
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
      </div>
    </PartnersLayout>
  )
}
