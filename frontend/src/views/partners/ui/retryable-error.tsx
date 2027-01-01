'use client'

import { useRouter } from 'next/navigation'
import { WidgetErrorState } from '@/shared/ui/feedback'

export function RetryableError({ title }: { title: string }) {
  const router = useRouter()

  return (
    <WidgetErrorState
      title={title}
      description='Check your connection and try again.'
      retryLabel='Try again'
      onRetry={() => router.refresh()}
      className='bg-card'
    />
  )
}
