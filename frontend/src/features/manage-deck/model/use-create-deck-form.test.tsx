import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeckAction } from '../server'
import { useCreateDeckForm } from './use-create-deck-form'

const push = vi.fn<(href: string) => void>()

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('../server', () => ({ createDeckAction: vi.fn() }))

const NEW_DECK_ID = 'deck-new'

describe('useCreateDeckForm', () => {
  beforeEach(() => {
    push.mockReset()
    vi.mocked(createDeckAction).mockReset()
  })

  it('should_open_the_deck_editor_after_the_create_dialog_flag_is_cleared', async () => {
    const events: string[] = []
    push.mockImplementation((href) => events.push(`push:${href}`))
    vi.mocked(createDeckAction).mockResolvedValue({
      success: true,
      data: { id: NEW_DECK_ID },
    } as Awaited<ReturnType<typeof createDeckAction>>)
    const wrapper = ({ children }: { children: ReactNode }) => (
      <NuqsTestingAdapter
        searchParams='?create-deck=true'
        onUrlUpdate={(event) =>
          events.push(`url:${event.searchParams.toString() || 'empty'}`)
        }
        hasMemory
      >
        {children}
      </NuqsTestingAdapter>
    )
    const { result } = renderHook(() => useCreateDeckForm(), { wrapper })

    act(() => result.current.form.setValue('title', 'Phrasal verbs'))
    await act(async () => {
      await result.current.onSubmit()
    })

    await waitFor(() =>
      expect(events).toEqual([
        'url:empty',
        `push:/vocab/decks/${NEW_DECK_ID}/edit`,
      ])
    )
  })

  it('should_stay_on_the_page_when_creation_fails', async () => {
    vi.mocked(createDeckAction).mockResolvedValue({
      success: false,
      error: 'Deck limit reached',
    } as Awaited<ReturnType<typeof createDeckAction>>)
    const { result } = renderHook(() => useCreateDeckForm(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NuqsTestingAdapter searchParams='?create-deck=true'>
          {children}
        </NuqsTestingAdapter>
      ),
    })

    act(() => result.current.form.setValue('title', 'Phrasal verbs'))
    await act(async () => {
      await result.current.onSubmit()
    })

    await waitFor(() => expect(createDeckAction).toHaveBeenCalledOnce())
    expect(push).not.toHaveBeenCalled()
  })
})
