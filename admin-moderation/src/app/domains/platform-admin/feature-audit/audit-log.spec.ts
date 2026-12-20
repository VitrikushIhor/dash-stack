import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing'
import { ApplicationRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen, within } from '@testing-library/angular'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_PORT,
  authInterceptor,
  type AccessCapability,
  type AccessPort,
} from '../../../shared/api'
import type {
  LearningPlatformAuditEventsForAdministrationQuery,
  LearningPlatformAuditEventsForAdministrationQueryVariables,
} from '../../../shared/generated'
import { AuditLog } from './audit-log'

type AuditPage = LearningPlatformAuditEventsForAdministrationQuery['learningPlatformAuditEvents']
type AuditEventRow = AuditPage['events'][number]
type Variables = LearningPlatformAuditEventsForAdministrationQueryVariables
type GraphqlBody<TVariables> = { query: string; variables: TVariables }

type Setup = {
  http: HttpTestingController
  user: UserEvent
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
}

const NOW = new Date(2026, 11, 19, 11, 9)
const VIEWPORT_HEIGHT = 1000
const OPERATION = 'learningPlatformAuditEvents'
const ADMIN = 'd4c8a1f0-6e23-4b9a-8c57-1f0e9b3a2d64'
const SENIOR = '5f02b8e3-91a4-4c7d-b6e0-3d18a7c2e594'
const TEST_ID = '8f2c1a9e-4b6d-4e21-9c3f-7a5d0b8e1f42'
const TOPIC_ID = '41b7e0c2-3d5f-4a68-b9e1-c2d4f6a8b0e3'
const CASE_ID = 'c7d20f4a-6b8e-4c13-a5d7-e9f1b3c5d7a9'
const LINEAGE_ID = '3e8b5d71-2a4c-4e6f-8b0d-1f3a5c7e9b2d'
const BLOCK_CASE_ID = 'a2f6c8e0-5b7d-4f19-8c3e-6d0a2b4f8e17'
const NEW_USER = 'e4b19c2d-7a05-4e83-b6f1-28d9c0a5e716'
const CURSOR_1 = 'cursor-after-page-1'
const CURSOR_2 = 'cursor-after-page-2'

const local = (day: number, hour: number, minute: number, month = 11, year = 2026): string =>
  new Date(year, month, day, hour, minute).toISOString()

function event(id: string, overrides: Partial<AuditEventRow>): AuditEventRow {
  return {
    id,
    action: 'MODERATION_TEST_REVIEWED',
    actorKey: `user:${ADMIN}`,
    targetKind: 'TEST',
    targetId: TEST_ID,
    reason: 'Reported as copied exam material.',
    occurredAt: local(19, 10, 12),
    expiresAt: local(15, 10, 12, 11, 2027),
    caseId: null,
    ...overrides,
  }
}

const TOPIC_PURGED = event('e-1', {
  action: 'MODERATION_TOPIC_PURGED',
  targetKind: 'TOPIC',
  targetId: TOPIC_ID,
  reason: 'Purge requested after the evidence period ended.',
  occurredAt: local(19, 11, 5),
})
const CASE_RESOLVED = event('e-2', {
  action: 'MODERATION_CASE_RESOLVED',
  targetKind: 'MODERATION_CASE',
  targetId: CASE_ID,
  reason: 'Copyright holder confirmed permission.',
  caseId: CASE_ID,
})
const LINEAGE_BLOCKED = event('e-3', {
  action: 'MODERATION_LINEAGE_BLOCKED',
  actorKey: `user:${SENIOR}`,
  targetKind: 'TEST_LINEAGE',
  targetId: LINEAGE_ID,
  reason: 'Copied exam material (ticket 2291).',
  caseId: BLOCK_CASE_ID,
})
const PREVIEWED = event('e-4', {
  action: 'MODERATION_LINEAGE_BLOCK_PREVIEWED',
  reason: 'PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW',
})
const REVIEWED = event('e-5', { reason: 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW' })
const ROLE_ASSIGNED = event('e-6', {
  action: 'PLATFORM_ROLE_ASSIGNED',
  targetKind: 'USER',
  targetId: NEW_USER,
  reason: 'Joins the trust and safety team.',
  occurredAt: local(18, 16, 20),
  expiresAt: local(14, 16, 20, 11, 2027),
})
const UNKNOWN = event('e-7', { action: 'MODERATION_SOMETHING_NEW', reason: 'Future event.' })
const BOOTSTRAP = event('e-8', {
  action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
  actorKey: 'system:learning-platform-bootstrap',
  targetKind: 'USER',
  targetId: ADMIN,
  reason: 'Initial platform administrator.',
  occurredAt: local(3, 9, 0, 10),
  expiresAt: local(3, 9, 0, 10, 2027),
})

const FIRST_PAGE: AuditPage = {
  hasNextPage: true,
  endCursor: CURSOR_1,
  events: [TOPIC_PURGED, CASE_RESOLVED, LINEAGE_BLOCKED, PREVIEWED, REVIEWED, ROLE_ASSIGNED],
}
const LAST_PAGE: AuditPage = {
  hasNextPage: false,
  endCursor: CURSOR_2,
  events: [UNKNOWN, BOOTSTRAP],
}
const EMPTY_PAGE_WITH_NEXT: AuditPage = { hasNextPage: true, endCursor: CURSOR_1, events: [] }

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

async function nextRequest(http: HttpTestingController): Promise<TestRequest> {
  const request: TestRequest = await vi.waitFor(() => http.expectOne('/graphql'))
  expect((request.request.body as GraphqlBody<Variables>).query).toContain(OPERATION)
  return request
}

async function respondPage(http: HttpTestingController, page: AuditPage): Promise<Variables> {
  const request = await nextRequest(http)
  const { variables } = request.request.body as GraphqlBody<Variables>
  request.flush({ data: { learningPlatformAuditEvents: page } })
  await settle()
  return variables
}

async function failNetwork(http: HttpTestingController): Promise<void> {
  ;(await nextRequest(http)).error(new ProgressEvent('error'), { status: 0 })
  await settle()
}

async function setup(
  page: AuditPage | null = FIRST_PAGE,
  capabilities: readonly AccessCapability[] = ['canReadAudit', 'canResolve']
): Promise<Setup> {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEWPORT_HEIGHT)
  const downgrade = vi.fn<AccessPort['downgrade']>()
  const access: AccessPort = {
    downgrade,
    clearSession: () => undefined,
    can: (capability) => capabilities.includes(capability),
    currentUserId: () => ADMIN,
    reloadAccess: () => undefined,
  }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter([{ path: 'audit', component: AuditLog }]),
      { provide: ACCESS_PORT, useValue: access },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigateByUrl('/audit')
  await settle()
  const http = TestBed.inject(HttpTestingController)
  if (page !== null) await respondPage(http, page)
  return { http, user: userEvent.setup(), downgrade }
}

function table(): HTMLElement {
  return screen.getByRole('table', { name: 'Audit events' })
}

function dataRows(): HTMLElement[] {
  return within(table()).getAllByRole('row').slice(1)
}

function rowOf(action: string): HTMLElement {
  const row = within(table()).getByText(action).closest<HTMLElement>('[role=row]')
  if (row === null) throw new Error(`No row for ${action}`)
  return row
}

function cellsOf(row: HTMLElement): string[] {
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim() ?? '')
}

function loadMoreButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Load more' })
}

describe('AuditLog', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('paging', () => {
    it('should read the newest 50 events once on open and show the page copy', async () => {
      const { http } = await setup(null)
      expect(screen.getByRole('status')).toHaveTextContent('Loading…')
      expect(await respondPage(http, FIRST_PAGE)).toEqual({ first: 50, after: null })

      expect(screen.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible()
      expect(
        screen.getByText(
          'Newest first. Entries are kept for one year. There is no search or filter yet.'
        )
      ).toBeVisible()
      expect(
        within(table())
          .getAllByRole('columnheader')
          .map((header) => header.textContent?.trim())
      ).toEqual(['When', 'Action', 'Actor', 'Target', 'Reason', 'Kept until'])
      expect(dataRows()).toHaveLength(6)
      expect(table()).toHaveAttribute('aria-rowcount', '-1')
      http.expectNone('/graphql')
    })

    it('should append the next page from the end cursor on Load more', async () => {
      const { http, user } = await setup()
      await user.click(loadMoreButton())
      expect(await respondPage(http, LAST_PAGE)).toEqual({ first: 50, after: CURSOR_1 })

      expect(dataRows()).toHaveLength(8)
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
      expect(table()).toHaveAttribute('aria-rowcount', '9')
    })

    it('should offer Load more instead of the empty state for an empty page with more', async () => {
      const { http, user } = await setup(EMPTY_PAGE_WITH_NEXT)
      expect(screen.queryByText('No audit events yet.')).toBeNull()
      expect(screen.queryByRole('table')).toBeNull()

      await user.click(loadMoreButton())
      expect(await respondPage(http, LAST_PAGE)).toEqual({ first: 50, after: CURSOR_1 })
      expect(dataRows()).toHaveLength(2)
    })

    it('should show the empty state when no event is left', async () => {
      await setup({ hasNextPage: false, endCursor: null, events: [] })
      expect(screen.getByRole('status')).toHaveTextContent('No audit events yet.')
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
    })
  })

  describe('columns', () => {
    it('should show time and relative time for today, and the kept-until date', async () => {
      await setup()
      expect(cellsOf(rowOf('Topic permanently deleted'))).toEqual([
        '11:05 · 4 minutes ago',
        'Topic permanently deleted',
        'User d4c8a1f0…',
        'TOPIC 41b7e0c2…',
        'Purge requested after the evidence period ended.',
        '15 Dec 2027',
      ])
      const time = within(rowOf('Topic permanently deleted')).getByText('11:05 · 4 minutes ago')
      expect(time).toHaveAttribute('datetime', TOPIC_PURGED.occurredAt)
    })

    it('should show "Yesterday" for the previous day and the date for older events', async () => {
      const { http, user } = await setup()
      expect(cellsOf(rowOf('Role assigned'))[0]).toBe('Yesterday 16:20')
      expect(cellsOf(rowOf('Role assigned'))[5]).toBe('14 Dec 2027')
      await user.click(loadMoreButton())
      await respondPage(http, LAST_PAGE)
      expect(cellsOf(rowOf('First administrator set up'))[0]).toBe('3 Nov 2026')
    })

    it('should show the full actor user ID in the title', async () => {
      await setup()
      const row = rowOf('Lineage blocked')
      expect(within(row).getByText('5f02b8e3…')).toHaveAttribute('title', SENIOR)
    })

    it('should name the bootstrap actor "System (bootstrap)"', async () => {
      const { http, user } = await setup()
      await user.click(loadMoreButton())
      await respondPage(http, LAST_PAGE)
      expect(cellsOf(rowOf('First administrator set up'))[2]).toBe('System (bootstrap)')
    })

    it('should show system reasons as their grey labels', async () => {
      await setup()
      const preview = within(rowOf('Lineage block previewed')).getByText('Public lineage preview')
      const review = within(rowOf('Test reviewed')).getByText('Public content review')
      expect(preview).toHaveClass('text-muted-foreground')
      expect(review).toHaveClass('text-muted-foreground')
      expect(
        within(rowOf('Role assigned')).getByText('Joins the trust and safety team.')
      ).not.toHaveClass('text-muted-foreground')
    })

    it('should give each target ID a copy button named after its kind', async () => {
      await setup()
      expect(
        within(rowOf('Role assigned')).getByRole('button', { name: 'Copy user ID' })
      ).toBeVisible()
      expect(
        within(rowOf('Case resolved')).getByRole('button', { name: 'Copy case ID' })
      ).toBeVisible()
      expect(
        within(rowOf('Lineage blocked')).getByRole('button', { name: 'Copy lineage ID' })
      ).toBeVisible()
      expect(
        within(rowOf('Test reviewed')).getByRole('button', { name: 'Copy test ID' })
      ).toBeVisible()
    })

    it('should show an unknown action as its raw code without breaking the row', async () => {
      const { http, user } = await setup()
      await user.click(loadMoreButton())
      await respondPage(http, LAST_PAGE)
      expect(cellsOf(rowOf('MODERATION_SOMETHING_NEW'))).toEqual([
        '10:12 · 57 minutes ago',
        'MODERATION_SOMETHING_NEW',
        'User d4c8a1f0…',
        'TEST 8f2c1a9e…',
        'Future event.',
        '15 Dec 2027',
      ])
    })
  })

  describe('links', () => {
    it('should link TEST and TOPIC targets to their review pages', async () => {
      await setup()
      expect(
        within(rowOf('Test reviewed')).getByRole('link', { name: '8f2c1a9e…' })
      ).toHaveAttribute('href', `/tests/${TEST_ID}`)
      expect(
        within(rowOf('Topic permanently deleted')).getByRole('link', { name: '41b7e0c2…' })
      ).toHaveAttribute('href', `/topics/${TOPIC_ID}`)
      expect(within(rowOf('Role assigned')).queryByRole('link')).toBeNull()
      expect(within(rowOf('Lineage blocked')).queryByRole('link', { name: '3e8b5d71…' })).toBeNull()
    })

    it('should offer "Resolve case…" with the case ID on a MODERATION_CASE target', async () => {
      await setup()
      const link = within(rowOf('Case resolved')).getByRole('link', {
        name: `Resolve case… ${CASE_ID}`,
      })
      expect(link).toHaveTextContent('Resolve case…')
      expect(link).toHaveAttribute('href', `/cases/resolve?caseId=${CASE_ID}`)
    })

    it('should offer "Resolve case…" with the opened case on a lineage block', async () => {
      await setup()
      const link = within(rowOf('Lineage blocked')).getByRole('link', {
        name: `Resolve case… ${BLOCK_CASE_ID}`,
      })
      expect(link).toHaveAttribute('href', `/cases/resolve?caseId=${BLOCK_CASE_ID}`)
    })

    it('should offer "Resolve case…" only on rows that carry a case ID', async () => {
      await setup()
      expect(within(table()).getAllByRole('link', { name: /^Resolve case/ })).toHaveLength(2)
      expect(
        within(rowOf('Test reviewed')).queryByRole('link', { name: /^Resolve case/ })
      ).toBeNull()
    })

    it('should hide "Resolve case…" when the role cannot resolve cases', async () => {
      await setup(FIRST_PAGE, ['canReadAudit'])
      expect(within(table()).queryByRole('link', { name: /^Resolve case/ })).toBeNull()
    })
  })

  describe('errors', () => {
    it('should show the network panel when the first page fails and retry it', async () => {
      const { http, user } = await setup(null)
      await failNetwork(http)

      const panel = await screen.findByRole('alert')
      expect(within(panel).getByText('Couldn’t reach the server')).toBeVisible()
      expect(within(panel).getByText('Retrying is safe: nothing is applied twice.')).toBeVisible()
      await user.click(within(panel).getByRole('button', { name: 'Retry' }))
      expect(await respondPage(http, FIRST_PAGE)).toEqual({ first: 50, after: null })
      expect(dataRows()).toHaveLength(6)
    })

    it('should keep the rows when a later page fails and retry the same cursor', async () => {
      const { http, user } = await setup()
      await user.click(loadMoreButton())
      await failNetwork(http)

      const alert = await screen.findByRole('alert')
      expect(dataRows()).toHaveLength(6)
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))
      expect(await respondPage(http, LAST_PAGE)).toEqual({ first: 50, after: CURSOR_1 })
      expect(dataRows()).toHaveLength(8)
    })

    it('should report a lost admin role to the access port and hide the log', async () => {
      const { http, downgrade } = await setup(null)
      ;(await nextRequest(http)).flush({
        data: null,
        errors: [
          { message: 'Platform administrator role required', extensions: { code: 'FORBIDDEN' } },
        ],
      })
      await settle()

      expect(downgrade).toHaveBeenCalledWith('PLATFORM_ADMIN_REQUIRED')
      expect(await screen.findByText('Platform administrators only.')).toBeVisible()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    })
  })
})
