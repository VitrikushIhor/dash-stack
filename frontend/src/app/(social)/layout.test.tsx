import { notFound } from 'next/navigation'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config'
import { getCurrentUser } from '@/entities/user/server'
import SocialLayout from './layout'

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND')
  }),
}))
vi.mock('@/entities/user/server', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/widgets/site-header', () => ({
  LearningHeader: ({ user }: { user: { firstName: string } | null }) => (
    <header>{user?.firstName} header</header>
  ),
}))

describe('SocialLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: { id: 'user-1', firstName: 'Olena', email: 'olena@example.test' },
      error: null,
      statusCode: 200,
    })
  })

  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
  })

  it('should answer not found while chat is off', async () => {
    await expect(
      SocialLayout({ children: <main>Chats</main> })
    ).rejects.toThrow('NOT_FOUND')

    expect(notFound).toHaveBeenCalledOnce()
    expect(getCurrentUser).not.toHaveBeenCalled()
  })

  it('should show the page below the header when chat is on', async () => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

    render(await SocialLayout({ children: <main>Chats</main> }))

    expect(screen.getByText('Olena header')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Chats')
    expect(notFound).not.toHaveBeenCalled()
  })
})
