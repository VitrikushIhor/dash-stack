'use client'

import { useRouter } from 'next/navigation'
import { WidgetErrorState } from '@/shared/ui/feedback'

type RetryableErrorProps = {
  title: string
  description?: string
}

export function RetryableError({
  title,
  description = 'Check your connection and try again.',
}: RetryableErrorProps) {
  const router = useRouter()

  return (
    <WidgetErrorState
      title={title}
      description={description}
      retryLabel='Try again'
      onRetry={() => router.refresh()}
      className='bg-card'
    />
  )
}
