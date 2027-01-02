import { unauthorized, useParams, useRouter } from 'next/navigation'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { socialApi } from '@/shared/api/social-api'
import { chatHub } from '@/shared/api/social-chat'
import { getCurrentUser } from '@/entities/user/server'
import { ChatPage } from './chat-page'

vi.mock('next/navigation', () => ({
  unauthorized: vi.fn(() => {
    throw new Error('UNAUTHORIZED')
  }),
  useParams: vi.fn(() => ({})),
  useRouter: vi.fn(),
}))
vi.mock('@/entities/user/server', () => ({ getCurrentUser: vi.fn() }))

type CurrentUser = Awaited<ReturnType<typeof getCurrentUser>>

const USER: NonNullable<CurrentUser['data']> = {
  id: 'user-1',
  firstName: 'Olena',
  email: 'olena@example.test',
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
}

const renderPage = async () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {await ChatPage()}
    </QueryClientProvider>
  )

describe('ChatPage', () => {
  const release = vi.fn()
  const refresh = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useParams).mockReturnValue({})
    vi.mocked(useRouter).mockReturnValue({
      refresh,
      back: vi.fn(),
      forward: vi.fn(),
      push: vi.fn(),
      replace: vi.fn(),
      prefetch: vi.fn(),
    })
    vi.spyOn(chatHub, 'acquire').mockReturnValue(release)
    vi.spyOn(socialApi, 'get').mockResolvedValue({
      items: [],
      nextCursor: null,
    })
  })

  afterEach(() => vi.restoreAllMocks())

  it('should need the hub connection while it is open', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: USER,
      error: null,
      statusCode: 200,
    })
    const { unmount } = await renderPage()

    expect(
      screen.getByRole('heading', { name: 'Chats', level: 1 })
    ).toBeInTheDocument()
    expect(chatHub.acquire).toHaveBeenCalled()
    expect(release).not.toHaveBeenCalled()

    unmount()
    expect(release).toHaveBeenCalledTimes(
      vi.mocked(chatHub.acquire).mock.calls.length
    )
  })

  it('should ask to sign in again when the session ended', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: null,
      error: 'Unauthorized',
      statusCode: 401,
    })

    await expect(ChatPage()).rejects.toThrow('UNAUTHORIZED')
    expect(unauthorized).toHaveBeenCalledOnce()
  })

  it('should offer to try again when the person is not loaded', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: null,
      error: 'Unavailable',
      statusCode: 503,
    })
    await renderPage()

    expect(screen.getByText('Couldn’t load your chats')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(refresh).toHaveBeenCalledOnce()
    expect(socialApi.get).not.toHaveBeenCalled()
  })
})
