import { Skeleton } from '@/shared/ui/core/skeleton'

const SKELETON_ROW_COUNT = 3

export function ChatListSkeleton() {
  return (
    <ul aria-label='Loading chats' aria-busy='true'>
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <li key={index} className='flex items-center gap-3 px-4 py-3'>
          <Skeleton className='size-11 shrink-0 rounded-full' />
          <div className='flex-1 space-y-2'>
            <Skeleton className='h-3.5 w-2/5' />
            <Skeleton className='h-2.5 w-4/5' />
          </div>
        </li>
      ))}
    </ul>
  )
}
