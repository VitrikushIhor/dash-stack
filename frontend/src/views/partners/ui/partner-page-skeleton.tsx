import { Skeleton } from '@/shared/ui/core/skeleton'
import { PartnerProfileLayout } from './partner-profile-layout'

export function PartnerPageSkeleton() {
  return (
    <PartnerProfileLayout>
      <div
        aria-busy='true'
        className='bg-card space-y-5 rounded-xl border p-6 shadow-xs'
      >
        <div className='flex items-center gap-4'>
          <Skeleton className='size-18 rounded-full' />
          <div className='space-y-2'>
            <Skeleton className='h-6 w-40' />
            <Skeleton className='h-3.5 w-24' />
          </div>
        </div>
        <Skeleton className='h-20' />
        <Skeleton className='h-12' />
      </div>
    </PartnerProfileLayout>
  )
}
