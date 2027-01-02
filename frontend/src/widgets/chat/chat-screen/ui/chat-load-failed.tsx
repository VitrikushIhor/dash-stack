import { WidgetErrorState } from '@/shared/ui/feedback'

export function ChatLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className='flex min-h-0 flex-1 items-center justify-center p-5'>
      <WidgetErrorState
        title='Couldn’t load this chat'
        description='Check your connection and try again.'
        retryLabel='Try again'
        onRetry={onRetry}
      />
    </div>
  )
}
