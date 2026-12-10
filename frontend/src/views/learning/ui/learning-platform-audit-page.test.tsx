import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningApiError } from '../api/learning-api'
import { learningQueryKeys } from '../api/learning-query-keys'
import { useLearningPlatformAuditEvents } from '../api/queries/use-learning-platform-audit-events'
import { LearningPlatformAuditPage } from './learning-platform-audit-page'

vi.mock('@/entities/user', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/entities/user')>()
  return { ...original, useCurrentUserState: vi.fn() }
})
vi.mock('../api/queries/use-learning-platform-audit-events', () => ({
  useLearningPlatformAuditEvents: vi.fn(),
}))

describe('LearningPlatformAuditPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function renderPage() {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    return render(
      <QueryClientProvider client={client}>
        <LearningPlatformAuditPage />
      </QueryClientProvider>
    )
  }

  it('should_show_only_the_authorized_audit_summary_page_and_load_more', () => {
    vi.mocked(useCurrentUserState).mockReturnValue({
      authState: {
        status: AUTH_STATE_STATUS.AUTHENTICATED,
        user: { id: 'admin-1', firstName: 'Ada', email: 'ada@example.test' },
      },
      refetch: vi.fn(),
    })
    const event = {
      id: 'event-1',
      actorKey: 'user:opaque-actor',
      action: 'MODERATION_TOPIC_REVIEWED',
      targetKind: 'TOPIC',
      targetId: 'topic-1',
      reason: 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW',
      occurredAt: '2026-12-10T12:00:00.000Z',
      expiresAt: '2027-12-10T12:00:00.000Z',
    }
    const fetchNextPage = vi.fn()
    vi.mocked(useLearningPlatformAuditEvents).mockReturnValue({
      data: {
        pages: [{ events: [event], endCursor: 'opaque', hasNextPage: true }],
      },
      isPending: false,
      isError: false,
      isSuccess: true,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage,
      refetch: vi.fn(),
      error: null,
    } as unknown as ReturnType<typeof useLearningPlatformAuditEvents>)

    renderPage()

    expect(
      screen.getByRole('heading', { name: 'Platform audit' })
    ).toBeInTheDocument()
    expect(screen.getByText('user:opaque-actor')).toBeInTheDocument()
    expect(
      screen.getByText('PUBLIC_OR_UNLISTED_CONTENT_REVIEW')
    ).toBeInTheDocument()
    expect(screen.queryByText(/details/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(fetchNextPage).toHaveBeenCalledOnce()
    expect(useLearningPlatformAuditEvents).toHaveBeenCalledWith(
      'admin-1',
      true,
      expect.any(Function)
    )
  })

  it('should_clear_and_hide_audit_data_after_access_is_revoked', async () => {
    vi.mocked(useCurrentUserState).mockReturnValue({
      authState: {
        status: AUTH_STATE_STATUS.AUTHENTICATED,
        user: { id: 'admin-1', firstName: 'Ada', email: 'ada@example.test' },
      },
      refetch: vi.fn(),
    })
    vi.mocked(useLearningPlatformAuditEvents).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      isSuccess: false,
      error: new LearningApiError('Forbidden', 'FORBIDDEN'),
    } as unknown as ReturnType<typeof useLearningPlatformAuditEvents>)

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const queryKey = learningQueryKeys.platformAuditEvents('admin-1')
    client.setQueryData(queryKey, {
      pages: [{ events: [{ id: 'stale-event' }] }],
    })
    render(
      <QueryClientProvider client={client}>
        <LearningPlatformAuditPage />
      </QueryClientProvider>
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'administrator access is required'
    )
    expect(screen.queryByText('user:opaque-actor')).not.toBeInTheDocument()
    await waitFor(() => expect(client.getQueryData(queryKey)).toBeUndefined())
  })
})
