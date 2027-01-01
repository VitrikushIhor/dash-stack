import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chatHub } from '@/shared/api/social-chat'
import { ChatPage } from './chat-page'

describe('ChatPage', () => {
  const release = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(chatHub, 'acquire').mockReturnValue(release)
  })

  afterEach(() => vi.restoreAllMocks())

  it('should need the hub connection while it is open', () => {
    const { unmount } = render(<ChatPage />)

    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument()
    expect(chatHub.acquire).toHaveBeenCalledOnce()
    expect(release).not.toHaveBeenCalled()

    unmount()
    expect(release).toHaveBeenCalledOnce()
  })
})
