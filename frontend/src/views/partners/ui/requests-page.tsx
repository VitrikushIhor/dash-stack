import { HydrationBoundary } from '@tanstack/react-query'
import { prefetchRequestLists } from '@/entities/chat-request/server'
import { getLanguageOptions } from '@/entities/language-profile/server'
import { RequestLists } from '@/widgets/chat-requests'
import { RequestsLayout } from './requests-layout'

export async function RequestsPage() {
  return (
    <RequestsLayout>
      <HydrationBoundary state={await prefetchRequestLists()}>
        <RequestLists languages={getLanguageOptions()} />
      </HydrationBoundary>
    </RequestsLayout>
  )
}
