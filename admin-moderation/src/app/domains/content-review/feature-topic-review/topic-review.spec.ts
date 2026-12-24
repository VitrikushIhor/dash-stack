import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing'
import { ApplicationRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter, withComponentInputBinding } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen, within } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_PORT,
  authInterceptor,
  type AccessCapability,
  type AccessPort,
} from '../../../shared/api'
import type { ReviewLearningTopicForModerationQuery } from '../../../shared/generated'
import {
  MemoryStorage,
  REVIEW_EXERCISE_IDS,
  REVIEW_TOPIC_ASSET_ID,
  REVIEW_TOPIC_CONTENT,
  REVIEW_TOPIC_ID,
  reviewedExercises,
  reviewedTopic,
} from '../../../testing'
import { RECENTLY_OPENED_STORAGE, RECENTLY_OPENED_STORAGE_KEY } from '../data'
import type { RecentlyOpenedItem, ReviewNavigationState } from '../model'
import { TopicReview } from './topic-review'

type ReviewedTopic = ReviewLearningTopicForModerationQuery['reviewLearningTopic']

type SetupOptions = {
  capabilities?: readonly AccessCapability[]
  state?: ReviewNavigationState
  exercise?: string
}

type Setup = {
  http: HttpTestingController
  access: { downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>> }
  storage: MemoryStorage
}

const TITLE = 'Talking about experiences'
const REASON = 'Reported as copied exam material (ticket 2291).'
const MEDIA_URL = `/api/learning/media/${REVIEW_TOPIC_ASSET_ID}/review/topics/${REVIEW_TOPIC_ID}`
const [FIRST_EXERCISE, SECOND_EXERCISE, THIRD_EXERCISE] = REVIEW_EXERCISE_IDS

/** Viewport observer for `@defer (on viewport)`: nothing is visible until `revealViewport()`. */
class ViewportObserverStub implements IntersectionObserver {
  static instances: ViewportObserverStub[] = []
  readonly root = null
  readonly rootMargin = '0px'
  readonly scrollMargin = '0px'
  readonly thresholds: readonly number[] = [0]
  private readonly targets = new Set<Element>()

  constructor(private readonly callback: IntersectionObserverCallback) {
    ViewportObserverStub.instances.push(this)
  }

  observe(target: Element): void {
    this.targets.add(target)
  }

  unobserve(target: Element): void {
    this.targets.delete(target)
  }

  disconnect(): void {
    this.targets.clear()
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }

  reveal(): void {
    const entries = [...this.targets].map(
      (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry
    )
    if (entries.length > 0) this.callback(entries, this)
  }
}

/** Fires the viewport triggers; the media request then stays pending until the test answers it. */
function revealViewport(): void {
  ViewportObserverStub.instances.forEach((observer) => observer.reveal())
  TestBed.tick()
}

async function setup({ capabilities = [], state, exercise }: SetupOptions = {}): Promise<Setup> {
  const storage = new MemoryStorage()
  const downgrade = vi.fn<AccessPort['downgrade']>()
  const access: AccessPort = {
    downgrade,
    clearSession: () => undefined,
    can: (capability) => capabilities.includes(capability),
    currentUserId: () => null,
    reloadAccess: () => undefined,
  }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter(
        [{ path: 'topics/:topicId', component: TopicReview }],
        withComponentInputBinding()
      ),
      { provide: ACCESS_PORT, useValue: access },
      { provide: RECENTLY_OPENED_STORAGE, useValue: storage },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/topics', REVIEW_TOPIC_ID], {
    state,
    queryParams: exercise === undefined ? {} : { exercise },
  })
  return { http: TestBed.inject(HttpTestingController), access: { downgrade }, storage }
}

function reviewRequest(http: HttpTestingController): Promise<TestRequest> {
  return vi.waitFor(() => http.expectOne('/graphql'))
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

async function respond(http: HttpTestingController, review: ReviewedTopic): Promise<void> {
  ;(await reviewRequest(http)).flush({ data: { reviewLearningTopic: review } })
  await settle()
}

async function fail(
  http: HttpTestingController,
  code: string,
  message = 'Rejected'
): Promise<void> {
  ;(await reviewRequest(http)).flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
}

async function expectNoMoreRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

function exerciseTrigger(name: RegExp): HTMLElement {
  return screen.getByRole('button', { name })
}

function exerciseItem(name: RegExp): HTMLElement {
  const item = exerciseTrigger(name).closest('section')
  if (item === null) throw new Error(`No exercise item for ${name}`)
  return item
}

async function openExercisesTab(): Promise<void> {
  await userEvent.click(screen.getByRole('tab', { name: 'Exercises (3)' }))
  await settle()
}

describe('TopicReview', () => {
  beforeEach(() => {
    ViewportObserverStub.instances = []
    vi.stubGlobal('IntersectionObserver', ViewportObserverStub)
  })

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('request', () => {
    it('should send exactly one review request when the page opens', async () => {
      const { http } = await setup()

      const request = await reviewRequest(http)
      expect(request.request.body).toEqual({
        query: expect.stringContaining('reviewLearningTopic(topicId: $topicId, reason: $reason)'),
        variables: { topicId: REVIEW_TOPIC_ID, reason: null },
      })
      request.flush({ data: { reviewLearningTopic: reviewedTopic() } })
      await settle()
      await screen.findByRole('heading', { level: 1, name: TITLE })

      await expectNoMoreRequests(http)
    })

    it('should send the reason that Find content passed in navigation state', async () => {
      const { http } = await setup({ state: { reviewReason: `  ${REASON}  ` } })

      const request = await reviewRequest(http)

      expect(request.request.body).toMatchObject({
        variables: { topicId: REVIEW_TOPIC_ID, reason: REASON },
      })
      request.flush({ data: { reviewLearningTopic: reviewedTopic() } })
      await settle()
    })

    it('should show the review skeleton while the request runs', async () => {
      const { http } = await setup()

      const request = await reviewRequest(http)

      expect(screen.getByRole('status')).toHaveTextContent('Loading…')
      request.flush({ data: { reviewLearningTopic: reviewedTopic() } })
      await settle()
    })

    it('should not send another request when tabs switch and exercises open or close', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())

      await openExercisesTab()
      await userEvent.click(exerciseTrigger(/Since or for\?/))
      await userEvent.click(exerciseTrigger(/Choose the right tense/))
      await userEvent.click(screen.getByRole('tab', { name: 'Materials' }))

      await expectNoMoreRequests(http)
    })
  })

  describe('header', () => {
    it('should show the title, visibility, version, topic ID and the audit banner', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())

      expect(screen.getByText('Topic review · read only')).toBeVisible()
      expect(screen.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
      expect(screen.getByText('Unlisted')).toBeVisible()
      expect(screen.getByText('Version 5')).toBeVisible()
      expect(screen.queryByText('Restricted')).not.toBeInTheDocument()
      expect(screen.getByText(REVIEW_TOPIC_ID)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Copy topic ID' })).toBeVisible()
      expect(screen.getByText('Your review is recorded in the audit log.')).toBeVisible()
    })

    it('should show the Restricted badge for a restricted topic', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic({ isRestricted: true }))

      expect(screen.getByText('Restricted')).toBeVisible()
    })

    it('should quote the reason for private content reviewed with a reason', async () => {
      const { http } = await setup({
        capabilities: ['canReview', 'canPurge'],
        state: { reviewReason: REASON },
      })
      await respond(http, reviewedTopic({ visibility: 'PRIVATE' }))

      const banner = screen.getByText('Private content · reviewed with reason').closest('[role]')
      expect(banner).toHaveAttribute('role', 'status')
      expect(banner).toHaveTextContent(`“${REASON}” Your review is recorded in the audit log.`)
    })

    it('should record the topic title in "Recently opened"', async () => {
      const { http, storage } = await setup()
      await respond(http, reviewedTopic())

      const stored: RecentlyOpenedItem[] = JSON.parse(
        storage.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? '[]'
      )
      expect(stored[0]).toMatchObject({ kind: 'topic', id: REVIEW_TOPIC_ID, title: TITLE })
      expect(stored[0]).not.toHaveProperty('exerciseId')
    })

    it('should keep the opened exercise in "Recently opened"', async () => {
      const { http, storage } = await setup({ exercise: SECOND_EXERCISE })
      await respond(http, reviewedTopic())

      const stored: RecentlyOpenedItem[] = JSON.parse(
        storage.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? '[]'
      )
      expect(stored[0]).toMatchObject({ id: REVIEW_TOPIC_ID, exerciseId: SECOND_EXERCISE })
    })
  })

  describe('tabs', () => {
    it('should open on Materials and name Exercises with the exercise count', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())

      const tabs = within(screen.getByRole('tablist', { name: 'Topic content' })).getAllByRole(
        'tab'
      )
      expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['Materials', 'Exercises (3)'])
      expect(screen.getByRole('tab', { name: 'Materials' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      expect(screen.getByRole('tabpanel')).toHaveTextContent('Present perfect: the link to now')
    })

    it('should show the exercises when the Exercises tab is chosen', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())

      await openExercisesTab()

      expect(screen.getByRole('tab', { name: 'Exercises (3)' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      expect(exerciseTrigger(/Choose the right tense/)).toBeVisible()
      expect(exerciseTrigger(/Since or for\?/)).toBeVisible()
      expect(exerciseTrigger(/Time words matching/)).toBeVisible()
    })
  })

  describe('materials', () => {
    async function openMaterials(): Promise<HTMLElement> {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      return screen.getByRole('article', { name: 'Materials' })
    }

    it('should render headings below the page title', async () => {
      const materials = await openMaterials()

      expect(
        within(materials).getByRole('heading', {
          level: 2,
          name: 'Present perfect: the link to now',
        })
      ).toBeVisible()
      expect(
        within(materials).getByRole('heading', { level: 3, name: 'Three common uses' })
      ).toBeVisible()
    })

    it('should render bold, italic and underlined text and line breaks', async () => {
      const materials = await openMaterials()

      expect(within(materials).getByText('present perfect').tagName).toBe('STRONG')
      expect(within(materials).getByText('now').tagName).toBe('EM')
      expect(within(materials).getByText('when').tagName).toBe('U')
      const paragraph = within(materials)
        .getByText(/Line one/)
        .closest('p')
      expect(paragraph).not.toBeNull()
      expect(paragraph?.querySelectorAll('br')).toHaveLength(1)
    })

    it('should render nested lists and the quote', async () => {
      const materials = await openMaterials()

      const ordered = within(materials).getAllByRole('list')[0]!
      expect(ordered.tagName).toBe('OL')
      const nested = within(ordered).getByText('The keys are still missing.').closest('ul')
      expect(nested).toHaveClass('list-[circle]')
      expect(
        within(materials)
          .getByText(/switch to the past simple/)
          .closest('blockquote')
      ).not.toBe(null)
    })

    it('should open a safe link in a new tab without opener or referrer', async () => {
      const materials = await openMaterials()

      const link = within(materials).getByRole('link', { name: 'grammar guide' })
      expect(link).toHaveAttribute('href', 'https://example.com/grammar')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })

    it('should show an unsafe link target as plain text', async () => {
      const materials = await openMaterials()

      expect(within(materials).getByText(/do not click/)).toBeVisible()
      expect(within(materials).queryByRole('link', { name: 'do not click' })).toBeNull()
      expect(within(materials).getAllByRole('link')).toHaveLength(1)
    })

    it('should never insert markup from content as HTML', async () => {
      const { http } = await setup()
      const content = {
        ...REVIEW_TOPIC_CONTENT,
        materials: {
          schemaVersion: 1,
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }],
            },
          ],
        },
      }
      await respond(http, reviewedTopic({ content }))

      const materials = screen.getByRole('article', { name: 'Materials' })
      expect(within(materials).getByText('<img src=x onerror=alert(1)>')).toBeVisible()
      expect(within(materials).queryByRole('img')).not.toBeInTheDocument()
    })

    it('should load a figure with the review reason once it reaches the viewport', async () => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/timeline')
      vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
      const { http } = await setup({
        capabilities: ['canReview', 'canPurge'],
        state: { reviewReason: REASON },
      })
      await respond(http, reviewedTopic({ visibility: 'PRIVATE' }))
      http.expectNone(MEDIA_URL)

      revealViewport()

      const media = await vi.waitFor(() => http.expectOne(MEDIA_URL))
      expect(media.request.method).toBe('POST')
      expect(media.request.body).toEqual({ reason: REASON })
      expect(screen.getByText('Loading image…')).toBeVisible()
      media.flush(new Blob(['x'], { type: 'image/png' }))
      await settle()

      expect(
        await screen.findByRole('img', { name: 'Past simple vs present perfect timeline' })
      ).toHaveAttribute('src', 'blob:http://localhost/timeline')
    })

    it('should show "Image unavailable" when the figure cannot be read', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())

      revealViewport()
      const media = await vi.waitFor(() => http.expectOne(MEDIA_URL))
      expect(media.request.body).toEqual({})
      media.flush(null, { status: 404, statusText: 'Not Found' })
      await settle()

      expect(await screen.findByText('Image unavailable')).toBeVisible()
      expect(screen.getByText('Past simple vs present perfect timeline')).toBeVisible()
    })

    it('should say when a topic has no materials', async () => {
      const { http } = await setup()
      await respond(
        http,
        reviewedTopic({
          content: {
            ...REVIEW_TOPIC_CONTENT,
            materials: { schemaVersion: 1, type: 'doc', content: [] },
          },
        })
      )

      expect(screen.getByText('There are no materials for this topic yet.')).toBeVisible()
    })
  })

  describe('exercises', () => {
    it('should expand the first exercise and collapse the others', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      await openExercisesTab()

      expect(exerciseTrigger(/Choose the right tense/)).toHaveAttribute('aria-expanded', 'true')
      expect(exerciseTrigger(/Since or for\?/)).toHaveAttribute('aria-expanded', 'false')
      expect(exerciseTrigger(/Time words matching/)).toHaveAttribute('aria-expanded', 'false')
    })

    it('should toggle an exercise with its trigger', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      await openExercisesTab()
      const trigger = exerciseTrigger(/Since or for\?/)

      await userEvent.click(trigger)
      expect(trigger).toHaveAttribute('aria-expanded', 'true')
      await userEvent.click(trigger)
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it('should render the exercise with the test review renderers', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      await openExercisesTab()

      const item = exerciseItem(/Choose the right tense/)
      const question = await within(item).findByRole('article', { name: 'Question 1' })
      expect(within(question).getByText('Single choice')).toBeVisible()
      expect(within(item).getByRole('article', { name: 'Question 5' })).toBeVisible()
      expect(within(item).queryByRole('region', { name: 'Published content' })).toBeNull()
    })

    it('should title exercises as h2 and their parts as h3 under the page h1', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      await openExercisesTab()

      expect(
        screen.getByRole('heading', { level: 2, name: /Choose the right tense/ })
      ).toBeVisible()
      const item = exerciseItem(/Choose the right tense/)
      expect(await within(item).findByRole('heading', { level: 3, name: /Part 1/ })).toBeVisible()
      expect(within(item).queryByRole('heading', { level: 2, name: /Part 1/ })).toBeNull()
    })

    it('should badge each exercise as Active or Restricted with its version and test ID', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic())
      await openExercisesTab()

      const restricted = exerciseItem(/Since or for\?/)
      expect(within(restricted).getByText('Restricted')).toBeVisible()
      expect(within(restricted).queryByText('Active')).toBeNull()
      expect(within(restricted).getByText('Version 2')).toBeVisible()
      expect(within(restricted).getByTitle(SECOND_EXERCISE)).toBeVisible()
      expect(within(restricted).getByRole('button', { name: 'Copy test ID' })).toBeVisible()
      expect(within(exerciseItem(/Choose the right tense/)).getByText('Active')).toBeVisible()
    })

    it('should number an untitled exercise', async () => {
      const { http } = await setup()
      const [first] = reviewedExercises()
      await respond(
        http,
        reviewedTopic({
          exercises: [{ ...first!, content: { ...(first!.content as object), title: ' ' } }],
        })
      )
      await userEvent.click(screen.getByRole('tab', { name: 'Exercises (1)' }))

      expect(exerciseTrigger(/Exercise 1/)).toBeVisible()
    })

    it('should say when a topic has no exercises', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic({ exercises: [] }))
      await userEvent.click(screen.getByRole('tab', { name: 'Exercises (0)' }))

      expect(screen.getByText('This topic has no exercises.')).toBeVisible()
    })
  })

  describe('exercise link', () => {
    it('should open the Exercises tab with the linked exercise expanded and focused', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
      const { http } = await setup({ exercise: SECOND_EXERCISE })
      await respond(http, reviewedTopic())

      expect(screen.getByRole('tab', { name: 'Exercises (3)' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      const trigger = exerciseTrigger(/Since or for\?/)
      expect(trigger).toHaveAttribute('aria-expanded', 'true')
      expect(exerciseTrigger(/Choose the right tense/)).toHaveAttribute('aria-expanded', 'false')
      await vi.waitFor(() => expect(trigger).toHaveFocus())
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
      expect(scrollIntoView.mock.contexts[0]).toBe(exerciseItem(/Since or for\?/))
    })

    it('should scroll without animation when the user prefers reduced motion', async () => {
      vi.stubGlobal('matchMedia', (query: string): Pick<MediaQueryList, 'matches' | 'media'> => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
      }))
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
      const { http } = await setup({ exercise: THIRD_EXERCISE })
      await respond(http, reviewedTopic())

      await vi.waitFor(() =>
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' })
      )
    })

    it('should ignore an exercise that is not part of the topic', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
      const { http } = await setup({ exercise: 'unknown-test' })
      await respond(http, reviewedTopic())

      expect(screen.getByRole('tab', { name: 'Materials' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      await openExercisesTab()
      expect(exerciseTrigger(/Choose the right tense/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).not.toHaveBeenCalled()
    })
  })

  describe('actions by capability', () => {
    it('should show no actions for a moderator', async () => {
      const { http } = await setup({ capabilities: ['canReview'] })
      await respond(http, reviewedTopic())
      await openExercisesTab()

      expect(screen.queryByRole('link', { name: 'Preview lineage block' })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: 'Permanently delete topic' })
      ).not.toBeInTheDocument()
    })

    it('should link "Preview lineage block" per exercise for a senior moderator', async () => {
      const { http } = await setup({ capabilities: ['canReview', 'canPreviewLineage'] })
      await respond(http, reviewedTopic())
      await openExercisesTab()

      const links = screen.getAllByRole('link', { name: 'Preview lineage block' })
      expect(links.map((link) => link.getAttribute('href'))).toEqual(
        [FIRST_EXERCISE, SECOND_EXERCISE, THIRD_EXERCISE].map((id) => `/tests/${id}/lineage`)
      )
      expect(
        screen.queryByRole('link', { name: 'Permanently delete topic' })
      ).not.toBeInTheDocument()
    })

    it('should follow "Preview lineage block" with Enter inside the accordion', async () => {
      const { http } = await setup({ capabilities: ['canReview', 'canPreviewLineage'] })
      await respond(http, reviewedTopic())
      await openExercisesTab()
      const link = within(exerciseItem(/Since or for\?/)).getByRole('link', {
        name: 'Preview lineage block',
      })
      const keydown = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      })

      link.dispatchEvent(keydown)

      expect(keydown.defaultPrevented).toBe(false)
    })

    it('should link "Permanently delete topic" to the deletion page for an admin', async () => {
      const { http } = await setup({
        capabilities: ['canReview', 'canPreviewLineage', 'canPurge'],
      })
      await respond(http, reviewedTopic())

      expect(screen.getByRole('link', { name: 'Permanently delete topic' })).toHaveAttribute(
        'href',
        `/deletion?kind=topic&targetId=${REVIEW_TOPIC_ID}`
      )
    })
  })

  describe('states and errors', () => {
    it('should show the private state for a moderator or senior moderator', async () => {
      const { http, access } = await setup()
      await fail(http, 'FORBIDDEN', 'Platform administrator role required for private content')

      const panel = screen.getByRole('status')
      expect(panel).toHaveTextContent('Only platform administrators can review private content.')
      expect(panel).toHaveTextContent(
        'This topic is private. Ask a platform administrator if it needs a review.'
      )
      expect(within(panel).getByRole('link', { name: 'Back to Find content' })).toHaveAttribute(
        'href',
        '/'
      )
      expect(access.downgrade).not.toHaveBeenCalled()
    })

    it.each([
      ['NOT_FOUND', 'Learning topic not found'],
      ['BAD_REQUEST', 'Moderation review request is invalid'],
    ])('should show "Not found or not reviewable" for %s', async (code, message) => {
      const { http } = await setup()
      await fail(http, code, message)

      const panel = screen.getByRole('status')
      expect(
        within(panel).getByRole('heading', { level: 1, name: 'Not found or not reviewable' })
      ).toBeVisible()
      expect(panel).toHaveTextContent(
        'Check the link or ID. Only published tests and topics can be reviewed.'
      )
    })

    it.each([
      [
        'SELF_MODERATION_TOPIC_REVIEW',
        'Staff cannot review retained topic content related to their own case',
      ],
      ['SELF_MODERATION_REVIEW', 'Staff cannot review retained content related to their own case'],
    ])('should show %s as a screen state, not as access loss', async (_code, message) => {
      const { http, access } = await setup()
      await fail(http, 'FORBIDDEN', message)

      const panel = screen.getByRole('status')
      expect(panel).toHaveTextContent('You can’t review this content')
      expect(panel).toHaveTextContent('Another staff member must handle this.')
      expect(access.downgrade).not.toHaveBeenCalled()
    })

    it('should report a role error to the access port and show no review', async () => {
      const { http, access } = await setup()
      await fail(http, 'FORBIDDEN', 'Learning platform moderation role required')

      expect(access.downgrade).toHaveBeenCalledExactlyOnceWith('MODERATION_ROLE_REQUIRED')
      expect(screen.queryByRole('heading')).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('should offer Retry after a network failure and send one new request', async () => {
      const { http } = await setup()
      ;(await reviewRequest(http)).error(new ProgressEvent('error'))
      await settle()

      const panel = screen.getByRole('alert')
      expect(panel).toHaveTextContent('Couldn’t reach the server')
      expect(panel).toHaveTextContent('Retrying is safe: nothing is applied twice.')
      await userEvent.click(within(panel).getByRole('button', { name: 'Retry' }))
      const retried = await reviewRequest(http)
      expect(retried.request.body).toMatchObject({
        variables: { topicId: REVIEW_TOPIC_ID, reason: null },
      })
      retried.flush({ data: { reviewLearningTopic: reviewedTopic() } })
      await settle()

      expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeVisible()
    })

    it('should show a topic whose content fails the schema as a state', async () => {
      const { http } = await setup()
      await respond(http, reviewedTopic({ content: { schemaVersion: 1, title: '<b>x</b>' } }))

      expect(screen.getByRole('status')).toHaveTextContent('This topic can’t be shown')
    })

    it('should show the state when one exercise fails the schema', async () => {
      const { http } = await setup()
      const [first, second] = reviewedExercises()
      await respond(
        http,
        reviewedTopic({ exercises: [first!, { ...second!, content: { schemaVersion: 2 } }] })
      )

      expect(screen.getByRole('status')).toHaveTextContent('This topic can’t be shown')
    })
  })

  describe('admin without a reason', () => {
    async function openReasonState(): Promise<HttpTestingController> {
      const { http } = await setup({ capabilities: ['canReview', 'canPurge'] })
      await fail(http, 'BAD_REQUEST', 'Moderation review reason must be 8 to 500 characters')
      return http
    }

    it('should show the inline reason field and "Review with reason"', async () => {
      await openReasonState()

      expect(screen.getByRole('heading', { name: 'Private content needs a reason' })).toBeVisible()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Review with reason' })).toBeVisible()
    })

    it('should not send a request while the reason is typed or when it is too short', async () => {
      const http = await openReasonState()
      const user = userEvent.setup()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), 'check')
      await user.click(screen.getByRole('button', { name: 'Review with reason' }))

      expect(screen.getByText('Reason must be 8 to 500 characters.')).toBeVisible()
      await expectNoMoreRequests(http)
    })

    it('should send one request with the submitted reason and show the review', async () => {
      const http = await openReasonState()
      const user = userEvent.setup()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), `${REASON} `)
      await user.click(screen.getByRole('button', { name: 'Review with reason' }))

      const request = await reviewRequest(http)
      expect(request.request.body).toMatchObject({
        variables: { topicId: REVIEW_TOPIC_ID, reason: REASON },
      })
      request.flush({ data: { reviewLearningTopic: reviewedTopic({ visibility: 'PRIVATE' }) } })
      await settle()
      expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeVisible()
      expect(screen.getByText('Private content · reviewed with reason')).toBeVisible()
      await expectNoMoreRequests(http)
    })
  })
})
