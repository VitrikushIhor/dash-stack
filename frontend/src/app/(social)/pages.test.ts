import { type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { globSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config'

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND')
  }),
}))

type PageModule = {
  default: (props: {
    params: Promise<Record<string, string>>
    searchParams: Promise<Record<string, string>>
  }) => ReactNode | Promise<ReactNode>
}

const PAGES = globSync('**/{page,layout}.tsx', { cwd: import.meta.dirname })

async function open(page: string) {
  const { default: Page } = (await import(
    join(import.meta.dirname, page)
  )) as PageModule

  return Page({
    params: Promise.resolve({ userId: 'user-2', conversationId: 'chat-1' }),
    searchParams: Promise.resolve({}),
  })
}

// The first import of a page also loads everything that it shows.
const IMPORT_TIMEOUT_MS = 20_000

describe('social pages', { timeout: IMPORT_TIMEOUT_MS }, () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
  })

  it('should find the pages', () => {
    expect(PAGES).toContain('partners/page.tsx')
  })

  it.each(PAGES)(
    'should answer not found by itself while chat is off: %s',
    (page) => expect(open(page)).rejects.toThrow('NOT_FOUND')
  )

  it.each(PAGES)('should open while chat is on: %s', async (page) => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

    await expect(open(page)).resolves.toBeDefined()
    expect(notFound).not.toHaveBeenCalled()
  })
})
