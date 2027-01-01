import { WidgetErrorState } from '@/shared/ui/feedback'

export function PartnersLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <WidgetErrorState
      title='Couldn’t load partners'
      description='Check your connection and try again. Your filters are kept.'
      retryLabel='Try again'
      onRetry={onRetry}
      className='bg-card'
    />
  )
}
