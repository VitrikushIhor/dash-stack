'use client'

import { type ReactNode } from 'react'
import { useLoadMoreFocus } from '@/shared/lib'
import { WidgetErrorState } from '@/shared/ui/feedback'
import { LoadMoreButton } from '@/shared/ui/load-more-button'
import {
  type ChatRequest,
  type RequestList as RequestListName,
  type useRequestList,
} from '@/entities/chat-request'
import { type LanguageOption } from '@/entities/language-profile'
import { useRemovedCardFocus } from '../model/use-removed-card-focus'
import { NoRequestsState } from './no-requests-state'
import { RequestCard } from './request-card'
import { RequestListSkeleton } from './request-list-skeleton'

type RequestListProps = {
  list: RequestListName
  state: ReturnType<typeof useRequestList>
  languages: readonly LanguageOption[]
  renderActions: (request: ChatRequest) => ReactNode
  onFocusLost: () => void
}

export function RequestList({
  list,
  state: {
    requests = [],
    totalCount,
    hasFailed,
    hasMore,
    isLoadingMore,
    hasLoadMoreFailed,
    reload,
    loadMore,
  },
  languages,
  renderActions,
  onFocusLost,
}: RequestListProps) {
  const { listRef, buttonRef, rememberEnd } = useLoadMoreFocus({
    count: requests.length,
    isLoadingMore,
    onFocusLost,
  })

  const focusEvents = useRemovedCardFocus({ requests, onFocusLost })

  const handleLoadMore = async () => {
    if (isLoadingMore) return

    rememberEnd()
    const hasRestarted = await loadMore()
    if (hasRestarted) onFocusLost()
  }

  if (hasFailed) {
    return (
      <WidgetErrorState
        title='Couldn’t load your requests'
        description='Check your connection and try again.'
        retryLabel='Try again'
        onRetry={() => {
          void reload()
          onFocusLost()
        }}
        className='bg-card'
      />
    )
  }
  if (totalCount === undefined) return <RequestListSkeleton />
  if (requests.length === 0 && !hasMore) return <NoRequestsState list={list} />

  return (
    <div className='space-y-6'>
      <ul ref={listRef} {...focusEvents} className='flex flex-col gap-3'>
        {requests.map((request) => (
          <li key={request.id}>
            <RequestCard
              request={request}
              languages={languages}
              actions={renderActions(request)}
            />
          </li>
        ))}
      </ul>
      {hasLoadMoreFailed && (
        <p role='alert' className='text-destructive text-center text-sm'>
          Couldn’t load more requests. Check your connection and try again.
        </p>
      )}
      {hasMore && (
        <div className='flex justify-center'>
          <LoadMoreButton
            ref={buttonRef}
            label='Load more requests'
            isLoading={isLoadingMore}
            hasFailed={hasLoadMoreFailed}
            onClick={() => void handleLoadMore()}
          />
        </div>
      )}
    </div>
  )
}
