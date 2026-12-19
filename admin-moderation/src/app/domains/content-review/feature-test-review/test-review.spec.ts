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
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_PORT,
  authInterceptor,
  type AccessCapability,
  type AccessPort,
} from '../../../shared/api'
import type { ReviewLearningTestForModerationQuery } from '../../../shared/generated'
import { MemoryStorage, REVIEW_TEST_ID, reviewedTest } from '../../../testing'
import { RECENTLY_OPENED_STORAGE, RECENTLY_OPENED_STORAGE_KEY } from '../data'
import type { RecentlyOpenedItem, ReviewNavigationState } from '../model'
import { TestReview } from './test-review'

type ReviewedTest = ReviewLearningTestForModerationQuery['reviewLearningTest']

type SetupOptions = {
  capabilities?: readonly AccessCapability[]
  state?: ReviewNavigationState
}

type Setup = {
  http: HttpTestingController
  access: { downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>> }
  storage: MemoryStorage
}

const TITLE = 'Present perfect vs past simple'
const REASON = 'Reported as copied exam material (ticket 2291).'
const REASON_ERROR = 'Reason must be 8 to 500 characters.'

async function setup({ capabilities = [], state }: SetupOptions = {}): Promise<Setup> {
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
        [{ path: 'tests/:testId', component: TestReview }],
        withComponentInputBinding()
      ),
      { provide: ACCESS_PORT, useValue: access },
      { provide: RECENTLY_OPENED_STORAGE, useValue: storage },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/tests', REVIEW_TEST_ID], { state })
  return { http: TestBed.inject(HttpTestingController), access: { downgrade }, storage }
}

function reviewRequest(http: HttpTestingController): Promise<TestRequest> {
  return vi.waitFor(() => http.expectOne('/graphql'))
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

async function respond(http: HttpTestingController, review: ReviewedTest): Promise<void> {
  ;(await reviewRequest(http)).flush({ data: { reviewLearningTest: review } })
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

describe('TestReview', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify())

  describe('request', () => {
    it('should send exactly one review request when the page opens', async () => {
      const { http } = await setup()

      const request = await reviewRequest(http)
      expect(request.request.body).toEqual({
        query: expect.stringContaining('reviewLearningTest(testId: $testId, reason: $reason)'),
        variables: { testId: REVIEW_TEST_ID, reason: null },
      })
      request.flush({ data: { reviewLearningTest: reviewedTest() } })
      await settle()
      await screen.findByRole('heading', { level: 1, name: TITLE })

      await expectNoMoreRequests(http)
    })

    it('should send the reason that Find content passed in navigation state', async () => {
      const { http } = await setup({ state: { reviewReason: `  ${REASON}  ` } })

      const request = await reviewRequest(http)

      expect(request.request.body).toMatchObject({
        variables: { testId: REVIEW_TEST_ID, reason: REASON },
      })
      request.flush({ data: { reviewLearningTest: reviewedTest() } })
      await settle()
    })

    it('should show the review skeleton while the request runs', async () => {
      const { http } = await setup()

      const request = await reviewRequest(http)

      expect(screen.getByRole('status')).toHaveTextContent('Loading…')
      request.flush({ data: { reviewLearningTest: reviewedTest() } })
      await settle()
    })
  })

  describe('header', () => {
    it('should show the title, visibility, version, test ID and the audit banner', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      expect(screen.getByText('Test review · read only')).toBeVisible()
      expect(screen.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
      expect(screen.getByText('Public')).toBeVisible()
      expect(screen.getByText('Version 3')).toBeVisible()
      expect(screen.queryByText('Restricted')).not.toBeInTheDocument()
      expect(screen.getByText(REVIEW_TEST_ID)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Copy test ID' })).toBeVisible()
      const banner = screen.getByText('Your review is recorded in the audit log.').closest('[role]')
      expect(banner).toHaveAttribute('role', 'status')
      expect(banner).toHaveTextContent('Your review is recorded in the audit log.')
      expect(banner).toHaveTextContent(
        'Only the published version is shown. Drafts are not available to moderation.'
      )
    })

    it.each([
      ['UNLISTED', 'Unlisted'],
      ['PRIVATE', 'Private'],
    ] as const)('should label %s content as "%s"', async (visibility, label) => {
      const { http } = await setup()
      await respond(http, reviewedTest({ visibility }))

      expect(screen.getByText(label)).toBeVisible()
    })

    it('should show the Restricted badge for restricted content', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest({ isRestricted: true }))

      expect(screen.getByText('Restricted')).toBeVisible()
    })

    it('should record the title in "Recently opened"', async () => {
      const { http, storage } = await setup()
      await respond(http, reviewedTest())

      const stored: RecentlyOpenedItem[] = JSON.parse(
        storage.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? '[]'
      )
      expect(stored[0]).toMatchObject({ kind: 'test', id: REVIEW_TEST_ID, title: TITLE })
    })
  })

  describe('actions by capability', () => {
    it('should show no actions for a moderator', async () => {
      const { http } = await setup({ capabilities: ['canReview'] })
      await respond(http, reviewedTest())

      expect(screen.queryByRole('link', { name: 'Preview lineage block' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Permanently delete' })).not.toBeInTheDocument()
    })

    it('should link "Preview lineage block" to the lineage page for a senior moderator', async () => {
      const { http } = await setup({ capabilities: ['canReview', 'canPreviewLineage'] })
      await respond(http, reviewedTest())

      expect(screen.getByRole('link', { name: 'Preview lineage block' })).toHaveAttribute(
        'href',
        `/tests/${REVIEW_TEST_ID}/lineage`
      )
      expect(screen.queryByRole('link', { name: 'Permanently delete' })).not.toBeInTheDocument()
    })

    it('should link "Permanently delete" to the deletion page with the target prefilled', async () => {
      const { http } = await setup({
        capabilities: ['canReview', 'canPreviewLineage', 'canPurge'],
      })
      await respond(http, reviewedTest())

      expect(screen.getByRole('link', { name: 'Permanently delete' })).toHaveAttribute(
        'href',
        `/deletion?kind=test&targetId=${REVIEW_TEST_ID}`
      )
    })
  })

  describe('read-only test', () => {
    it('should render the summary and the groups with instruction and shared text', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const content = await screen.findByRole('region', { name: 'Published content' })
      expect(
        within(content).getByText('Choose the right tense in everyday situations.')
      ).toBeVisible()
      expect(within(content).getByText('5 in 2 groups')).toBeVisible()
      expect(
        within(content).getByRole('heading', { name: 'Part 1 · Choose the tense' })
      ).toBeVisible()
      expect(
        within(content).getByRole('heading', { name: 'Part 2 · Write and match' })
      ).toBeVisible()
      expect(
        within(content).getByText('Read the dialogue, then answer questions 1–2.')
      ).toBeVisible()
      expect(within(content).getByText('Anna:').tagName).toBe('STRONG')
    })

    it('should mark the correct single choice option and show the explanation', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const question = await screen.findByRole('article', { name: 'Question 1' })
      expect(within(question).getByText('Single choice')).toBeVisible()
      const options = within(question).getAllByRole('listitem')
      expect(options.map((option) => option.textContent?.trim())).toEqual([
        'went',
        'has been Correct',
        'was going',
      ])
      expect(question).toHaveTextContent(
        'Explanation · “This year” is unfinished time, so we use the present perfect.'
      )
    })

    it('should mark every correct multiple choice option and hide an empty explanation', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const question = await screen.findByRole('article', { name: 'Question 2' })
      expect(within(question).getByText('Multiple choice')).toBeVisible()
      expect(within(question).getAllByText('Correct')).toHaveLength(2)
      expect(within(question).queryByText('Explanation')).not.toBeInTheDocument()
    })

    it('should list the accepted answers of a text question', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const question = await screen.findByRole('article', { name: 'Question 3' })
      expect(within(question).getByText('Text answer')).toBeVisible()
      expect(within(question).getByText('write').tagName).toBe('EM')
      expect(within(question).getByText('Accepted answers')).toBeVisible()
      expect(within(question).getByText('written')).toBeVisible()
    })

    it('should number the gaps and list each gap with its mode and answers', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const question = await screen.findByRole('article', { name: 'Question 4' })
      expect(within(question).getByText('Fill in the gaps')).toBeVisible()
      expect(question).toHaveTextContent('Hi Tom! I [1] you for ages. We [2] last summer.')
      const table = within(question).getByRole('table', { name: 'Gap answers' })
      const rows = within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell'))
      expect(
        rows.map(([gap, mode]) => [gap?.textContent?.trim(), mode?.textContent?.trim()])
      ).toEqual([
        ['1', 'Typed'],
        ['2', 'Select'],
      ])
      const [typed, select] = rows.map((cells) => cells[2])
      expect(within(typed!).getByText('haven’t seen')).toBeVisible()
      expect(within(typed!).getByText('have not seen')).toBeVisible()
      expect(select).toHaveTextContent('met · correct')
      expect(within(select!).getByText('have met')).toBeVisible()
    })

    it('should show the correct matching pairs', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest())

      const question = await screen.findByRole('article', { name: 'Question 5' })
      expect(within(question).getByText('Matching')).toBeVisible()
      const [first, second] = within(question).getAllByRole('listitem')
      expect(within(first!).getByText('since 2019')).toBeVisible()
      expect(within(first!).getByText('Present perfect')).toBeVisible()
      expect(within(second!).getByText('last Monday')).toBeVisible()
      expect(within(second!).getByText('Past simple')).toBeVisible()
    })

    it('should show content that fails the schema as a state, not as raw data', async () => {
      const { http } = await setup()
      await respond(http, reviewedTest({ content: { schemaVersion: 1, title: '<b>x</b>' } }))

      expect(screen.getByRole('status')).toHaveTextContent('This test can’t be shown')
      expect(screen.getByRole('link', { name: 'Back to Find content' })).toHaveAttribute(
        'href',
        '/'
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
        'This test is private. Ask a platform administrator if it needs a review.'
      )
      expect(within(panel).getByRole('link', { name: 'Back to Find content' })).toBeVisible()
      expect(access.downgrade).not.toHaveBeenCalled()
    })

    it.each([
      ['NOT_FOUND', 'Learning test not found'],
      ['BAD_REQUEST', 'Moderation review request is invalid'],
    ])('should show "Not found or not reviewable" for %s', async (code, message) => {
      const { http } = await setup()
      await fail(http, code, message)

      const panel = screen.getByRole('status')
      expect(panel).toHaveTextContent('Not found or not reviewable')
      expect(panel).toHaveTextContent(
        'Check the link or ID. Only published tests and topics can be reviewed.'
      )
    })

    it('should show self-moderation as a screen state, not as access loss', async () => {
      const { http, access } = await setup()
      await fail(
        http,
        'FORBIDDEN',
        'Staff cannot review retained content related to their own case'
      )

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
      await userEvent.click(within(panel).getByRole('button', { name: 'Retry' }))
      const retried = await reviewRequest(http)
      expect(retried.request.body).toMatchObject({
        variables: { testId: REVIEW_TEST_ID, reason: null },
      })
      retried.flush({ data: { reviewLearningTest: reviewedTest() } })
      await settle()

      expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeVisible()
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
      expect(
        screen.getByText('Reviewing private content is recorded with your reason in the audit log.')
      ).toBeVisible()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Review with reason' })).toBeVisible()
    })

    it('should not send a request while the reason is typed', async () => {
      const http = await openReasonState()
      const user = userEvent.setup()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), REASON)

      await expectNoMoreRequests(http)
    })

    it('should keep a too short reason on screen with the error and send nothing', async () => {
      const http = await openReasonState()
      const user = userEvent.setup()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), 'check')
      await user.click(screen.getByRole('button', { name: 'Review with reason' }))

      expect(screen.getByText(REASON_ERROR)).toBeVisible()
      expect(screen.getByText('5 / 500')).toBeVisible()
      await expectNoMoreRequests(http)
    })

    it('should send one request with the submitted reason and show the review', async () => {
      const http = await openReasonState()
      const user = userEvent.setup()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), `${REASON} `)
      await user.click(screen.getByRole('button', { name: 'Review with reason' }))

      const request = await reviewRequest(http)
      expect(request.request.body).toMatchObject({
        variables: { testId: REVIEW_TEST_ID, reason: REASON },
      })
      request.flush({ data: { reviewLearningTest: reviewedTest({ visibility: 'PRIVATE' }) } })
      await settle()
      expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeVisible()
      await expectNoMoreRequests(http)
    })
  })
})
