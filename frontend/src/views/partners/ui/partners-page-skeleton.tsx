import { Skeleton } from '@/shared/ui/core/skeleton'
import { PartnerListSkeleton } from '@/widgets/partners'
import { PartnersLayout } from './partners-layout'

export function PartnersPageSkeleton() {
  return (
    <PartnersLayout>
      <div className='bg-card rounded-xl border p-4 shadow-xs'>
        <Skeleton className='h-48 lg:h-14' />
      </div>
      <PartnerListSkeleton />
    </PartnersLayout>
  )
}
