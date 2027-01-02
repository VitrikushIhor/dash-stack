'use client'

import { useRouter } from 'next/navigation'
import { WidgetErrorState } from '@/shared/ui/feedback'

export function UserLoadFailed() {
  const router = useRouter()

  return (
    <WidgetErrorState
      title='Couldn’t load your chats'
      description='Check your connection and try again.'
      retryLabel='Try again'
      onRetry={() => router.refresh()}
      className='bg-card m-4 md:m-0'
    />
  )
}
