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
import { screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_PORT,
  authInterceptor,
  type AccessCapability,
  type AccessPort,
} from '../../../shared/api'
import type {
  PreviewLineageBlockImpactForModerationQuery,
  PreviewLineageBlockImpactForModerationQueryVariables,
} from '../../../shared/generated'
import { LineageBlock } from './lineage-block'

type Preview = PreviewLineageBlockImpactForModerationQuery['previewLearningTestLineageBlockImpact']
type Entry = Preview['entries'][number]

type Setup = {
  http: HttpTestingController
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
  harness: RouterTestingHarness
}

const TEST_ID = '8f2c1a9e-5b1d-4c47-9a0e-2f3b6d7c8e91'
const ROOT_ID = '3e8b5d71-0a2c-4f6e-8b9d-1c2e3f4a5b6c'
const REASON = 'Reported as copied exam material (ticket 2291).'
const REASON_ERROR = 'Reason must be 8 to 500 characters.'
const ALL_CAPABILITIES: readonly AccessCapability[] = [
  'canReview',
  'canPreviewLineage',
  'canBlock',
  'canResolve',
]

function entries(from: number, count: number): Entry[] {
  return Array.from({ length: count }, (_, index) => ({
    testId: `test-${from + index}`,
    title: `Lineage test ${from + index}`,
    authorUserId: `author-${from + index}`,
    visibility: 'PUBLIC',
    isRestricted: false,
  }))
}

function preview(overrides: Partial<Preview> = {}): Preview {
  const page = overrides.entries ?? entries(1, 20)
  return {
    totalTestCount: 48,
    blockedTestCount: 0,
    rootLineageId: ROOT_ID,
    scopeRevision: 7,
    hasNextPage: true,
    endCursor: page.at(-1)?.testId ?? 'cursor-hidden',
    entries: page,
    ...overrides,
  }
}

async function setup(capabilities: readonly AccessCapability[] = ALL_CAPABILITIES): Promise<Setup> {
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
        [{ path: 'tests/:testId/lineage', component: LineageBlock }],
        withComponentInputBinding()
      ),
      { provide: ACCESS_PORT, useValue: access },
    ],
  })
  const harness = await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/tests', TEST_ID, 'lineage'])
  return { http: TestBed.inject(HttpTestingController), downgrade, harness }
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

function nextRequest(http: HttpTestingController): Promise<TestRequest> {
  return vi.waitFor(() => http.expectOne('/graphql'))
}

function variablesOf(request: TestRequest): PreviewLineageBlockImpactForModerationQueryVariables {
  const body = request.request.body as {
    variables: PreviewLineageBlockImpactForModerationQueryVariables
  }
  return body.variables
}

async function respond(http: HttpTestingController, page: Preview): Promise<TestRequest> {
  const request = await nextRequest(http)
  request.flush({ data: { previewLearningTestLineageBlockImpact: page } })
  await settle()
  return request
}

async function fail(http: HttpTestingController, message: string, code: string): Promise<void> {
  ;(await nextRequest(http)).flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
}

async function failNetwork(http: HttpTestingController): Promise<void> {
  ;(await nextRequest(http)).error(new ProgressEvent('error'), { status: 0 })
  await settle()
}

async function expectNoMoreRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

function loadMoreButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Load more' })
}

function table(): HTMLElement {
  return screen.getByRole('table', { name: 'Tests in this lineage' })
}

describe('LineageBlock', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify())

  describe('cursor pages', () => {
    it('should request the first 20 tests without a cursor or reason', async () => {
      const { http } = await setup()

      const request = await respond(http, preview())

      expect(request.request.body).toMatchObject({
        query: expect.stringContaining('previewLearningTestLineageBlockImpact('),
      })
      expect(variablesOf(request)).toEqual({
        testId: TEST_ID,
        first: 20,
        afterTestId: null,
        reason: null,
      })
      await expectNoMoreRequests(http)
    })

    it('should show the impact summary while more pages exist', async () => {
      const { http } = await setup()

      await respond(http, preview())

      expect(
        screen.getByRole('heading', { level: 2, name: '48 tests will be blocked' })
      ).toBeInTheDocument()
      expect(screen.getByText('20 shown · more on next pages')).toBeInTheDocument()
      expect(table()).toHaveAttribute('aria-rowcount', '-1')
      expect(
        screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())
      ).toEqual(['Title', 'Test ID', 'Author ID', 'Visibility', 'Status'])
      expect(screen.getByText('Lineage test 1')).toBeInTheDocument()
    })

    it('should load the next page after the end cursor only on Load more', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await expectNoMoreRequests(http)

      await userEvent.click(loadMoreButton())
      const request = await respond(http, preview({ entries: entries(21, 20) }))

      expect(variablesOf(request)).toMatchObject({ first: 20, afterTestId: 'test-20' })
      expect(screen.getByText('40 shown · more on next pages')).toBeInTheDocument()
    })

    it('should compute the hidden count only after the last page', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())
      await respond(http, preview({ entries: entries(21, 20) }))
      expect(screen.queryByText(/hidden/)).not.toBeInTheDocument()

      await userEvent.click(loadMoreButton())
      await respond(http, preview({ entries: entries(41, 5), hasNextPage: false }))

      expect(
        screen.getByText('45 shown · 3 hidden (no permission or not published)')
      ).toBeInTheDocument()
      expect(table()).toHaveAttribute('aria-rowcount', '46')
      expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    })

    it('should offer Load more instead of an empty state for an empty page with a next page', async () => {
      const { http } = await setup()

      await respond(http, preview({ entries: [], endCursor: 'test-hidden-20' }))

      expect(screen.getByText('No tests you can see on this page')).toBeInTheDocument()
      expect(screen.getByText('0 shown · more on next pages')).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()

      await userEvent.click(loadMoreButton())
      const request = await respond(http, preview({ entries: entries(1, 3), hasNextPage: false }))

      expect(variablesOf(request)).toMatchObject({ afterTestId: 'test-hidden-20' })
      expect(screen.queryByText('No tests you can see on this page')).not.toBeInTheDocument()
      expect(
        screen.getByText('3 shown · 45 hidden (no permission or not published)')
      ).toBeInTheDocument()
    })

    it('should keep the table and offer Load more when a later page is empty', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())

      await respond(http, preview({ entries: [], endCursor: 'test-hidden-40' }))

      expect(table()).toBeInTheDocument()
      expect(screen.queryByText('No tests you can see on this page')).not.toBeInTheDocument()
      expect(screen.getByText('20 shown · more on next pages')).toBeInTheDocument()
      expect(loadMoreButton()).toBeEnabled()
    })
  })

  describe('scope revision', () => {
    it('should show the lineage-changed banner and not append a page from another revision', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())

      await respond(http, preview({ entries: entries(21, 20), scopeRevision: 8 }))

      expect(
        screen.getByText('The lineage changed while you were reviewing it. Refresh the preview.')
      ).toBeInTheDocument()
      expect(screen.getByText('20 shown · more on next pages')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Block lineage…' })).toBeDisabled()
    })

    it('should start again at page 1 on Refresh in the banner', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())
      await respond(http, preview({ entries: entries(21, 20), scopeRevision: 8 }))
      const [bannerRefresh] = screen.getAllByRole('button', { name: 'Refresh' })

      await userEvent.click(bannerRefresh)
      const request = await respond(http, preview({ scopeRevision: 8 }))

      expect(variablesOf(request)).toMatchObject({ afterTestId: null })
      expect(
        screen.queryByText('The lineage changed while you were reviewing it. Refresh the preview.')
      ).not.toBeInTheDocument()
      expect(screen.getByText('20 shown · more on next pages')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Block lineage…' })).toBeEnabled()
    })

    it('should treat a cursor rejected by the backend as a changed lineage', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())

      await fail(http, 'Moderation review request is invalid', 'BAD_REQUEST')

      expect(
        screen.getByText('The lineage changed while you were reviewing it. Refresh the preview.')
      ).toBeInTheDocument()
      expect(table()).toBeInTheDocument()
    })
  })

  describe('block action', () => {
    it('should warn and disable Block lineage when part of the lineage is already blocked', async () => {
      const { http } = await setup()

      await respond(http, preview({ blockedTestCount: 2 }))

      expect(
        screen.getByText(
          'Part of this lineage is already blocked. Continue in the existing moderation case.'
        )
      ).toBeInTheDocument()
      expect(
        screen.getByText(
          '2 tests in this lineage are blocked by an open case. A new block is not possible until that case is resolved.'
        )
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Resolve a case…' })).toHaveAttribute(
        'href',
        '/cases/resolve'
      )
      expect(screen.getByRole('button', { name: 'Block lineage…' })).toBeDisabled()
    })

    it('should open the block dialog hook when the block is allowed', async () => {
      const { http, harness } = await setup()
      await respond(http, preview())
      const page = harness.routeDebugElement?.componentInstance as LineageBlock

      await userEvent.click(screen.getByRole('button', { name: 'Block lineage…' }))

      expect(page.blockDialogOpen()).toBe(true)
      await expectNoMoreRequests(http)
    })

    it('should hide Block lineage without the block capability', async () => {
      const { http } = await setup(['canReview', 'canPreviewLineage'])

      await respond(http, preview())

      expect(screen.queryByRole('button', { name: 'Block lineage…' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to test review' })).toHaveAttribute(
        'href',
        `/tests/${TEST_ID}`
      )
    })
  })

  describe('errors', () => {
    it('should show the senior-only state and report the role loss', async () => {
      const { http, downgrade } = await setup()

      await fail(http, 'Senior moderator role required for lineage preview', 'FORBIDDEN')

      expect(
        screen.getByRole('heading', { name: 'Senior moderators and administrators only' })
      ).toBeInTheDocument()
      expect(
        screen.getByText('Lineage previews and blocks need a senior moderation role.')
      ).toBeInTheDocument()
      expect(downgrade).toHaveBeenCalledWith('SENIOR_MODERATION_ROLE_REQUIRED')
    })

    it.each([
      'Staff cannot preview a lineage containing their own test',
      'Staff cannot preview content related to a case they opened',
    ])('should show the self-moderation state for "%s"', async (message) => {
      const { http, downgrade } = await setup()

      await fail(http, message, 'FORBIDDEN')

      expect(
        screen.getByRole('heading', { name: 'Another staff member must handle this' })
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to test review' })).toBeInTheDocument()
      expect(downgrade).not.toHaveBeenCalled()
    })

    it('should show the not-found state for an unknown test', async () => {
      const { http } = await setup()

      await fail(http, 'Learning test not found', 'NOT_FOUND')

      expect(
        screen.getByRole('heading', { name: 'Not found or not reviewable' })
      ).toBeInTheDocument()
    })

    it('should retry the first page after a network failure', async () => {
      const { http } = await setup()
      await failNetwork(http)
      expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t reach the server')

      await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
      const request = await respond(http, preview())

      expect(variablesOf(request)).toMatchObject({ afterTestId: null })
      expect(screen.getByText('48 tests will be blocked')).toBeInTheDocument()
    })

    it('should keep loaded pages and retry the same cursor after a later network failure', async () => {
      const { http } = await setup()
      await respond(http, preview())
      await userEvent.click(loadMoreButton())
      await failNetwork(http)

      expect(table()).toBeInTheDocument()
      expect(screen.getByText('Couldn’t reach the server')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
      const request = await respond(http, preview({ entries: entries(21, 20) }))

      expect(variablesOf(request)).toMatchObject({ afterTestId: 'test-20' })
      expect(screen.getByText('40 shown · more on next pages')).toBeInTheDocument()
    })
  })

  describe('private anchor reason', () => {
    async function openReasonForm(): Promise<HttpTestingController> {
      const { http } = await setup()
      await fail(http, 'Moderation review reason must be 8 to 500 characters', 'BAD_REQUEST')
      return http
    }

    it('should ask for a reason inline when the private anchor needs one', async () => {
      await openReasonForm()

      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Preview with reason' })).toBeInTheDocument()
    })

    it('should send nothing while typing or for a reason that is too short', async () => {
      const http = await openReasonForm()

      await userEvent.type(screen.getByRole('textbox', { name: 'Reason' }), 'short')
      await expectNoMoreRequests(http)
      await userEvent.click(screen.getByRole('button', { name: 'Preview with reason' }))

      expect(screen.getByText(REASON_ERROR)).toBeInTheDocument()
      await expectNoMoreRequests(http)
    })

    it('should send one request with the trimmed reason and keep it for later pages', async () => {
      const http = await openReasonForm()
      await userEvent.type(screen.getByRole('textbox', { name: 'Reason' }), `  ${REASON}  `)
      await expectNoMoreRequests(http)

      await userEvent.click(screen.getByRole('button', { name: 'Preview with reason' }))
      const first = await respond(http, preview())
      await expectNoMoreRequests(http)

      expect(variablesOf(first)).toMatchObject({ reason: REASON, afterTestId: null })

      await userEvent.click(loadMoreButton())
      const next = await respond(http, preview({ entries: entries(21, 20) }))

      expect(variablesOf(next)).toMatchObject({ reason: REASON, afterTestId: 'test-20' })
    })
  })
})
