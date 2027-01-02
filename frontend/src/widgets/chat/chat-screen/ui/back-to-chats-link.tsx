import Link from 'next/link'
import { ChevronLeftIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'

/** Only on a phone: on a wide screen the list is next to the chat. */
export function BackToChatsLink() {
  return (
    <Link
      href={ROUTES.chat}
      aria-label='Back to chats'
      className='focus-visible:outline-ring -ms-3 flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-2 md:hidden'
    >
      <ChevronLeftIcon aria-hidden='true' className='size-5 rtl:rotate-180' />
    </Link>
  )
}
