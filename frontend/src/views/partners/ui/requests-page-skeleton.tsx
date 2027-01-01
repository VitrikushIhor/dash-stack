import { Skeleton } from '@/shared/ui/core/skeleton'
import { RequestListSkeleton } from '@/widgets/chat-requests'
import { RequestsLayout } from './requests-layout'

export function RequestsPageSkeleton() {
  return (
    <RequestsLayout>
      <Skeleton className='h-9 w-52' />
      <RequestListSkeleton />
    </RequestsLayout>
  )
}
