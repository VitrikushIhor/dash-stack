import Link from 'next/link'
import { MessageSquareOffIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'

/** The same for an unknown ID and for a chat of other people: the service does not tell them apart. */
export function ChatNotAvailable() {
  return (
    <EmptyState
      icon={MessageSquareOffIcon}
      title='This chat is not available'
      description='The link is wrong, or you are not in this chat.'
      titleAs='h2'
      className='flex-1 rounded-none border-0 bg-transparent'
      action={
        <Button asChild variant='outline'>
          <Link href={ROUTES.chat}>Back to chats</Link>
        </Button>
      }
    />
  )
}
