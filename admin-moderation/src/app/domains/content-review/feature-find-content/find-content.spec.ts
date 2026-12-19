import { ChangeDetectionStrategy, Component } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { render, screen, within } from '@testing-library/angular'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { MemoryStorage } from '../../../testing'
import { RECENTLY_OPENED_STORAGE, RECENTLY_OPENED_STORAGE_KEY } from '../data'
import type { RecentlyOpenedItem, ReviewNavigationState } from '../model'
import { FindContent } from './find-content'

@Component({
  selector: 'am-review-stub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Review page</p>',
})
class ReviewStub {}

const TEST_ID = '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114'
const TOPIC_ID = '41b7e0c2-9a5f-4c3e-8d16-2f7a90c1e5b3'
const EXERCISE_LINK = `https://dashstack.app/learning/topics/${TOPIC_ID}/exercises/${TEST_ID}`
const REASON = 'Reported as copied exam material (ticket 2291).'
const REASON_ERROR = 'Reason must be 8 to 500 characters.'
const LINK_LABEL = 'Test or topic link or ID'
const REASON_LABEL = 'Review reason (optional)'

type Setup = { user: UserEvent; router: Router; storage: MemoryStorage }

async function setup(stored: readonly RecentlyOpenedItem[] = []): Promise<Setup> {
  const storage = new MemoryStorage()
  if (stored.length > 0) storage.setItem(RECENTLY_OPENED_STORAGE_KEY, JSON.stringify(stored))
  await render(FindContent, {
    providers: [
      provideRouter([
        { path: 'tests/:testId', component: ReviewStub },
        { path: 'topics/:topicId', component: ReviewStub },
      ]),
      { provide: RECENTLY_OPENED_STORAGE, useValue: storage },
    ],
  })
  return { user: userEvent.setup(), router: TestBed.inject(Router), storage }
}

function linkField(): HTMLElement {
  return screen.getByRole('textbox', { name: LINK_LABEL })
}

function navigationState(router: Router): ReviewNavigationState | undefined {
  return router.lastSuccessfulNavigation()?.extras.state
}

function openReview(user: UserEvent): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Open review' }))
}

describe('FindContent', () => {
  describe('empty state', () => {
    it('should show the field, the Test / Topic toggle, the optional reason and the help', async () => {
      await setup()
      expect(linkField()).toHaveAttribute('placeholder', 'Paste a link from Dash Stack or an ID')
      expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('textbox', { name: REASON_LABEL })).toHaveAttribute(
        'placeholder',
        'Why are you opening this content?'
      )
      expect(
        screen.getByText(
          'Required only for private content. Only platform administrators can review private content.'
        )
      ).toBeVisible()
      expect(screen.getByText('0 / 500')).toBeVisible()
      expect(screen.getByRole('heading', { name: 'Where to find a link' })).toBeVisible()
      expect(screen.getByText('Paste it above. Exercise links open their topic.')).toBeVisible()
    })

    it('should hide "Recently opened" when nothing was opened', async () => {
      await setup()
      expect(screen.queryByRole('list', { name: /Recently opened/ })).not.toBeInTheDocument()
    })
  })

  describe('recognising input', () => {
    it('should recognise an exercise link as its topic with the exercise highlighted', async () => {
      const { user } = await setup()
      await user.type(linkField(), EXERCISE_LINK)
      expect(screen.getByText('Recognised:')).toBeVisible()
      expect(screen.getByText(TOPIC_ID)).toBeVisible()
      expect(screen.getByText('8f2c1a9e…')).toHaveAttribute('title', TEST_ID)
      expect(screen.getByText(/will be highlighted/)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Topic' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('should hide the help while the field has a value', async () => {
      const { user } = await setup()
      await user.type(linkField(), TEST_ID)
      expect(
        screen.queryByRole('heading', { name: 'Where to find a link' })
      ).not.toBeInTheDocument()
    })
  })

  describe('opening a review', () => {
    it('should open a test link at /tests/:id without state when the reason is empty', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), `https://dashstack.app/learning/tests/${TEST_ID}/`)
      await openReview(user)
      expect(router.url).toBe(`/tests/${TEST_ID}`)
      expect(navigationState(router)).toEqual({})
    })

    it('should open a bare ID as a topic when Topic is pressed', async () => {
      const { user, router } = await setup()
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      await user.type(linkField(), TOPIC_ID)
      await openReview(user)
      expect(router.url).toBe(`/topics/${TOPIC_ID}`)
    })

    it('should open an exercise link as its topic with the exercise in the query', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), EXERCISE_LINK)
      await openReview(user)
      expect(router.url).toBe(`/topics/${TOPIC_ID}?exercise=${TEST_ID}`)
    })

    it('should carry the trimmed reason in navigation state and never in the URL', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), TEST_ID)
      await user.type(screen.getByRole('textbox', { name: REASON_LABEL }), `  ${REASON}  `)
      await openReview(user)
      expect(navigationState(router)).toEqual({ reviewReason: REASON })
      expect(router.url).toBe(`/tests/${TEST_ID}`)
      expect(decodeURIComponent(router.url)).not.toContain('ticket')
    })

    it('should remember the opened content first in "Recently opened"', async () => {
      const { user, storage } = await setup()
      await user.type(linkField(), EXERCISE_LINK)
      await openReview(user)
      const stored: unknown = JSON.parse(storage.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? '[]')
      expect(stored).toEqual([
        expect.objectContaining({ kind: 'topic', id: TOPIC_ID, exerciseId: TEST_ID }),
      ])
    })
  })

  describe('validation', () => {
    it('should ask for a link or ID when the field is empty', async () => {
      const { user, router } = await setup()
      await openReview(user)
      expect(screen.getByText('Enter a test or topic link, or an ID.')).toBeVisible()
      expect(linkField()).toHaveFocus()
      expect(router.url).toBe('/')
    })

    it('should reject a link that is not a test, topic or exercise', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), 'https://dashstack.app/learning/tests/new')
      await openReview(user)
      expect(
        screen.getByText('This isn’t a Dash Stack test, topic or exercise link.')
      ).toBeVisible()
      expect(router.url).toBe('/')
    })

    it('should reject an ID longer than 128 characters', async () => {
      const { user, router } = await setup()
      await user.click(linkField())
      await user.paste('a'.repeat(129))
      await openReview(user)
      expect(screen.getByText('IDs are 1 to 128 characters, without spaces.')).toBeVisible()
      expect(router.url).toBe('/')
    })

    it('should block a filled reason shorter than 8 characters (m03)', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), `https://dashstack.app/learning/topics/${TOPIC_ID}`)
      const reason = screen.getByRole('textbox', { name: REASON_LABEL })
      await user.type(reason, 'spam')
      await openReview(user)
      expect(screen.getByText(REASON_ERROR)).toBeVisible()
      expect(screen.getByText('4 / 500')).toBeVisible()
      expect(reason).toHaveFocus()
      expect(router.url).toBe('/')
    })

    it('should treat a blank reason as no reason', async () => {
      const { user, router } = await setup()
      await user.type(linkField(), TEST_ID)
      await user.type(screen.getByRole('textbox', { name: REASON_LABEL }), '   ')
      await openReview(user)
      expect(screen.queryByText(REASON_ERROR)).not.toBeInTheDocument()
      expect(router.url).toBe(`/tests/${TEST_ID}`)
      expect(navigationState(router)).toEqual({})
    })
  })

  describe('recently opened', () => {
    const now = Date.now()
    const stored: RecentlyOpenedItem[] = [
      {
        kind: 'test',
        id: TEST_ID,
        title: 'Present perfect vs past simple',
        openedAt: new Date(now - 2 * 3_600_000 - 60_000).toISOString(),
      },
      {
        kind: 'topic',
        id: TOPIC_ID,
        exerciseId: TEST_ID,
        openedAt: new Date(now - 26 * 3_600_000).toISOString(),
      },
    ]

    function recentList(): HTMLElement {
      return screen.getByRole('list', { name: /Recently opened/ })
    }

    it('should list stored items with kind, title or ID, short ID and when', async () => {
      await setup(stored)
      const [testRow, topicRow] = within(recentList()).getAllByRole('listitem')
      expect(testRow).toHaveTextContent('Test')
      expect(
        within(testRow).getByRole('link', { name: 'Present perfect vs past simple' })
      ).toHaveAttribute('href', `/tests/${TEST_ID}`)
      expect(within(testRow).getByText('8f2c1a9e…a114')).toBeVisible()
      expect(within(testRow).getByText('2 hours ago')).toBeVisible()
      expect(within(topicRow).getByRole('link', { name: TOPIC_ID })).toHaveAttribute(
        'href',
        `/topics/${TOPIC_ID}?exercise=${TEST_ID}`
      )
      expect(within(topicRow).getByText('Yesterday')).toBeVisible()
    })

    it('should reopen an item and move it to the top', async () => {
      const { user, router, storage } = await setup(stored)
      await user.click(screen.getByRole('link', { name: TOPIC_ID }))
      expect(router.url).toBe(`/topics/${TOPIC_ID}?exercise=${TEST_ID}`)
      const ids = parseIds(storage.getItem(RECENTLY_OPENED_STORAGE_KEY))
      expect(ids).toEqual([TOPIC_ID, TEST_ID])
    })

    it('should clear the list and localStorage', async () => {
      const { user, storage } = await setup(stored)
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      expect(screen.queryByRole('list', { name: /Recently opened/ })).not.toBeInTheDocument()
      expect(storage.getItem(RECENTLY_OPENED_STORAGE_KEY)).toBeNull()
    })
  })
})

function parseIds(raw: string | null): string[] {
  const value: unknown = JSON.parse(raw ?? '[]')
  return Array.isArray(value)
    ? value.flatMap((entry: unknown) =>
        typeof entry === 'object' && entry !== null && 'id' in entry && typeof entry.id === 'string'
          ? [entry.id]
          : []
      )
    : []
}
