import { Skeleton } from '@/shared/ui/core/skeleton'
import { BackToChatsLink } from './back-to-chats-link'
import { MessageListSkeleton } from './message-list-skeleton'

export function OpenChatSkeleton() {
  return (
    <>
      <div className='flex items-center gap-3 border-b px-5 py-3.5'>
        <BackToChatsLink />
        <Skeleton className='size-10 rounded-full' />
        <Skeleton className='h-4 w-32' />
      </div>
      <MessageListSkeleton />
    </>
  )
}
