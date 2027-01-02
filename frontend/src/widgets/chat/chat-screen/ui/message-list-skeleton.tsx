import { Skeleton } from '@/shared/ui/core/skeleton'

export function MessageListSkeleton() {
  return (
    <div
      role='status'
      aria-label='Loading messages'
      className='flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-5'
    >
      <Skeleton className='h-11 w-3/5 rounded-[0.875rem]' />
      <Skeleton className='h-11 w-2/5 self-end rounded-[0.875rem]' />
      <Skeleton className='h-16 w-1/2 rounded-[0.875rem]' />
    </div>
  )
}
