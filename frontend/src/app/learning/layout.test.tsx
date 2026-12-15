import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentUser } from '@/entities/user/server'
import LearningLayout from './layout'

vi.mock('server-only', () => ({}))
vi.mock('@/entities/user/server', () => ({
  getCurrentUser: vi.fn(),
}))
vi.mock('@/widgets/site-header', () => ({
  LearningHeader: ({ user }: { user: { firstName: string } | null }) => (
    <header>
      {user ? `${user.firstName} learning header` : 'Guest learning header'}
    </header>
  ),
}))

describe('LearningLayout', () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: null,
      error: 'Unauthorized',
      statusCode: 401,
    })
  })

  it('should_render_the_guest_header_above_the_page_content', async () => {
    render(await LearningLayout({ children: <main>Tests catalog</main> }))

    expect(screen.getByText('Guest learning header')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Tests catalog')
  })

  it('should_pass_the_signed_in_user_to_the_header', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: { id: 'user-1', firstName: 'Olena', email: 'olena@example.test' },
      error: null,
      statusCode: 200,
    })

    render(await LearningLayout({ children: <main>Tests catalog</main> }))

    expect(screen.getByText('Olena learning header')).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })
})
