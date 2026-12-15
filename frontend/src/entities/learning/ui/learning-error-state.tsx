import { AlertCircle, RefreshCcw } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import { LearningStateCard } from './learning-state-card'
import { LEARNING_PILL_TONE } from './learning-status-pill'

export function LearningErrorState({
  title,
  message,
  reset,
}: {
  title: string
  message: string
  reset?: () => void
}) {
  return (
    <LearningStateCard
      icon={AlertCircle}
      tone={LEARNING_PILL_TONE.DESTRUCTIVE}
      title={title}
      description={message}
      actions={
        reset && (
          <Button variant='outline' onClick={reset}>
            <RefreshCcw className='size-4' aria-hidden='true' />
            Try Again
          </Button>
        )
      }
    />
  )
}
