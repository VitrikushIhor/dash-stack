import { useRouter } from 'next/navigation'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { socialApi } from '@/shared/api/social-api'
import type { Partner } from '@/entities/partner'
import { PartnerSendRequest } from './partner-send-request'

vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const post = vi.spyOn(socialApi, 'post')
const refresh = vi.fn()

const person = (name: string): Partner => ({
  profile: {
    userId: `id-${name}`,
    displayName: name,
    avatarKey: null,
    about: null,
    nativeLanguages: ['en'],
    learningLanguage: 'uk',
    learningLevel: 'A2',
    interests: [],
  },
  activity: 'TODAY',
  isMutualMatch: false,
  request: null,
  conversationId: null,
  nextRequestAt: null,
})

const view = (partner: Partner) => (
  <QueryClientProvider client={new QueryClient()}>
    <PartnerSendRequest partner={partner} />
  </QueryClientProvider>
)

async function sendTo(name: string) {
  post.mockResolvedValueOnce({
    id: 'request-1',
    box: 'OUTGOING',
    sentAt: '2027-01-01T12:00:00Z',
    expiresAt: '2027-01-15T12:00:00Z',
  })
  await userEvent.click(
    screen.getByRole('button', { name: `Send a request to ${name}` })
  )
  await userEvent.type(
    screen.getByLabelText('Introduce yourself'),
    'Hi! Let us talk about films.'
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
}

describe('PartnerSendRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useRouter).mockReturnValue({ refresh } as unknown as ReturnType<
      typeof useRouter
    >)
  })

  it('should show the new state without waiting for the server', async () => {
    render(view(person('Emma')))

    await sendTo('Emma')

    const sent = await screen.findByText('Request sent')
    await waitFor(() => expect(sent).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('should refresh the pages in the history after a change', async () => {
    const { unmount } = render(view(person('Emma')))
    await sendTo('Emma')
    await screen.findByText('Request sent')

    unmount()

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should show the new state on the old page from the history and read it again', async () => {
    const oldCopy = person('Emma')
    const { unmount } = render(view(oldCopy))
    await sendTo('Emma')
    await screen.findByText('Request sent')
    unmount()
    refresh.mockClear()

    render(view(oldCopy))

    expect(screen.getByText('Request sent')).toBeInTheDocument()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should show what the server says later', async () => {
    const queryClient = new QueryClient()
    const open = (partner: Partner) => (
      <QueryClientProvider client={queryClient}>
        <PartnerSendRequest partner={partner} />
      </QueryClientProvider>
    )
    const { rerender } = render(open(person('Emma')))
    await sendTo('Emma')
    await screen.findByText('Request sent')

    rerender(open(person('Emma')))

    expect(
      screen.getByRole('button', { name: 'Send a request to Emma' })
    ).toBeInTheDocument()
  })

  it('should not read a profile again without a change', () => {
    render(view(person('Emma'))).unmount()

    expect(refresh).not.toHaveBeenCalled()
  })
})
