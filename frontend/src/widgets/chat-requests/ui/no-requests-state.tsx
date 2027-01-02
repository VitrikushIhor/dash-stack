import Link from 'next/link'
import { InboxIcon, MessageSquareIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import {
  REQUEST_LIMITS,
  REQUEST_LIST,
  type RequestList,
} from '@/entities/chat-request'

const EMPTY_LISTS = {
  [REQUEST_LIST.INCOMING]: {
    icon: InboxIcon,
    title: 'No requests yet',
    description: 'When someone wants to chat, you will see it here.',
  },
  [REQUEST_LIST.OUTGOING]: {
    icon: MessageSquareIcon,
    title: 'You have no open requests',
    description: `A request stays open for ${REQUEST_LIMITS.openDays} days.`,
  },
} as const

export function NoRequestsState({ list }: { list: RequestList }) {
  return (
    <EmptyState
      {...EMPTY_LISTS[list]}
      titleAs='h2'
      className='bg-card'
      action={
        <Button asChild>
          <Link href={ROUTES.partners}>Find a partner</Link>
        </Button>
      }
    />
  )
}
