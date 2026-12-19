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
import { toast } from '@spartan-ng/brain/sonner'
import { screen, waitFor, within } from '@testing-library/angular'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ACCESS_PORT,
  authInterceptor,
  type AccessCapability,
  type AccessPort,
} from '../../../shared/api'
import type {
  BlockLearningTestLineageForModerationMutation,
  BlockLearningTestLineageForModerationMutationVariables,
  PreviewLineageBlockImpactForModerationQuery,
} from '../../../shared/generated'
import { LineageBlock } from './lineage-block'

type Preview = PreviewLineageBlockImpactForModerationQuery['previewLearningTestLineageBlockImpact']
type Blocked = BlockLearningTestLineageForModerationMutation['blockLearningTestLineage']

type Setup = {
  http: HttpTestingController
  user: UserEvent
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
}

const TEST_ID = '8f2c1a9e-5b1d-4c47-9a0e-2f3b6d7c8e91'
const ROOT_ID = '3e8b5d71-0c24-4f9a-b1e6-d27a48c09f35'
const CASE_ID = 'c7d20f4a-1e83-4b96-a2c5-90e1f3b7d6a8'
const REASON = 'Copied exam material distributed without permission (ticket 2291).'
const OTHER_REASON = 'Copied exam material shared in a public group (ticket 2292).'
const CONFIRMATION = 'CONFIRM_LEARNING_LINEAGE_BLOCK'
const DIALOG_TITLE = 'Block this lineage?'
const ACKNOWLEDGE = 'I understand this blocks 48 tests'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ALL_CAPABILITIES: readonly AccessCapability[] = [
  'canReview',
  'canPreviewLineage',
  'canBlock',
  'canResolve',
]

const BACKEND_MESSAGES = {
  scopeChanged: 'Lineage changed; refresh the impact preview before blocking',
  membershipChanged: 'Lineage membership changed; refresh the impact preview',
  alreadyBlocked:
    'Part of this lineage is already blocked; continue in the existing moderation case',
  selfOwned: 'Staff cannot block a lineage containing their own test',
  selfCase: 'Staff cannot adjudicate a case they opened',
  seniorRequired: 'Senior moderator role required to block a test lineage',
  notFound: 'Learning test not found',
} as const

function preview(overrides: Partial<Preview> = {}): Preview {
  return {
    totalTestCount: 48,
    blockedTestCount: 0,
    rootLineageId: ROOT_ID,
    scopeRevision: 17,
    hasNextPage: true,
    endCursor: 'test-1',
    entries: [
      {
        testId: 'test-1',
        title: 'Present perfect vs past simple',
        authorUserId: 'author-1',
        visibility: 'PUBLIC',
        isRestricted: false,
      },
    ],
    ...overrides,
  }
}

const BLOCKED: Blocked = {
  caseId: CASE_ID,
  affectedTestCount: 48,
  rootLineageId: ROOT_ID,
  scopeRevision: 17,
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

function nextRequest(http: HttpTestingController): Promise<TestRequest> {
  return vi.waitFor(() => http.expectOne('/graphql'))
}

async function respondPreview(http: HttpTestingController, page: Preview = preview()) {
  const request = await nextRequest(http)
  expect(request.request.body).toMatchObject({
    query: expect.stringContaining('previewLearningTestLineageBlockImpact'),
  })
  request.flush({ data: { previewLearningTestLineageBlockImpact: page } })
  await settle()
  return request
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
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/tests', TEST_ID, 'lineage'])
  const http = TestBed.inject(HttpTestingController)
  await respondPreview(http)
  return { http, user: userEvent.setup(), downgrade }
}

async function openDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Block lineage…' }))
  return screen.findByRole('alertdialog', { name: DIALOG_TITLE })
}

function confirmButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Block lineage' })
}

async function fillAndConfirm(user: UserEvent, reason = REASON): Promise<void> {
  const field = screen.getByRole('textbox', { name: 'Reason' })
  await user.clear(field)
  await user.type(field, `  ${reason}  `)
  const box = screen.getByRole('checkbox', { name: ACKNOWLEDGE })
  if (box.getAttribute('aria-checked') !== 'true') await user.click(box)
  await user.click(confirmButton())
}

async function nextBlock(http: HttpTestingController) {
  const request = await nextRequest(http)
  expect(request.request.body).toMatchObject({
    query: expect.stringContaining('blockLearningTestLineage'),
  })
  const variables = (
    request.request.body as { variables: BlockLearningTestLineageForModerationMutationVariables }
  ).variables
  return { request, variables }
}

async function failBlock(http: HttpTestingController, message: string, code: string) {
  const block = await nextBlock(http)
  block.request.flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
  return block.variables
}

async function failBlockNetwork(http: HttpTestingController) {
  const block = await nextBlock(http)
  block.request.error(new ProgressEvent('error'), { status: 0 })
  await settle()
  return block.variables
}

async function expectNoMoreRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

describe('BlockLineageDialog', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.restoreAllMocks()
  })

  describe('form', () => {
    it('should show the impact with N, the reason hint and the acknowledgement', async () => {
      const { user } = await setup()
      const dialog = await openDialog(user)
      expect(
        within(dialog).getByText(
          '48 tests will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content.'
        )
      ).toBeVisible()
      expect(within(dialog).getByText('Shown in the audit log. 8–500 characters.')).toBeVisible()
      expect(within(dialog).getByRole('checkbox', { name: ACKNOWLEDGE })).toBeVisible()
    })

    it('should focus Cancel first and keep Block lineage disabled until the reason is valid and the box is checked', async () => {
      const { user } = await setup()
      await openDialog(user)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
      expect(confirmButton()).toBeDisabled()

      await user.type(screen.getByRole('textbox', { name: 'Reason' }), '  short  ')
      await user.click(screen.getByRole('checkbox', { name: ACKNOWLEDGE }))
      expect(confirmButton()).toBeDisabled()

      await user.clear(screen.getByRole('textbox', { name: 'Reason' }))
      await user.type(screen.getByRole('textbox', { name: 'Reason' }), REASON)
      expect(confirmButton()).toBeEnabled()

      await user.click(screen.getByRole('checkbox', { name: ACKNOWLEDGE }))
      expect(confirmButton()).toBeDisabled()
    })

    it('should close on Cancel without a request and keep the reason when reopened', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await user.type(screen.getByRole('textbox', { name: 'Reason' }), REASON)
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await expectNoMoreRequests(http)

      await openDialog(user)
      expect(screen.getByRole('textbox', { name: 'Reason' })).toHaveValue(REASON)
    })

    it('should not offer the block without the block capability', async () => {
      await setup(['canReview', 'canPreviewLineage'])
      expect(screen.queryByRole('button', { name: 'Block lineage…' })).toBeNull()
    })
  })

  describe('success', () => {
    it('should send the revision, the trimmed reason, the confirmation and a UUID key', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      const { request, variables } = await nextBlock(http)
      expect(variables).toEqual({
        testId: TEST_ID,
        expectedScopeRevision: 17,
        reason: REASON,
        confirmation: CONFIRMATION,
        idempotencyKey: expect.stringMatching(UUID_PATTERN),
      })
      request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
    })

    it('should lock the form and mark the button busy while the block is in flight', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      const { request } = await nextBlock(http)

      const busy = screen.getByRole('button', { name: 'Blocking…' })
      expect(busy).toHaveAttribute('aria-busy', 'true')
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeDisabled()
      await user.click(busy)
      await user.keyboard('{Escape}')
      expect(screen.getByRole('alertdialog', { name: DIALOG_TITLE })).toBeVisible()

      request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
    })

    it('should replace the preview with the receipt, toast and send no further preview', async () => {
      const toastSuccess = vi.spyOn(toast, 'success')
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      ;(await nextBlock(http)).request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()

      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(screen.getByRole('heading', { level: 1, name: 'Lineage blocked' })).toBeVisible()
      const status = screen.getByRole('status')
      expect(within(status).getByText('Lineage blocked · 48 tests')).toBeVisible()
      expect(screen.getByText(CASE_ID)).toBeVisible()
      expect(
        screen.getByText('Save this ID: it is the only way to resolve the case later.')
      ).toBeVisible()
      expect(screen.getByRole('button', { name: 'Copy case ID' })).toBeVisible()
      expect(screen.getByText(ROOT_ID)).toBeVisible()
      expect(screen.getByText('Scope revision').nextElementSibling).toHaveTextContent('17')
      expect(screen.getByText('Affected tests').nextElementSibling).toHaveTextContent('48')
      expect(screen.getByRole('link', { name: 'Resolve this case later…' })).toHaveAttribute(
        'href',
        `/cases/resolve?caseId=${CASE_ID}`
      )
      expect(screen.getByRole('link', { name: 'Back to test review' })).toHaveAttribute(
        'href',
        `/tests/${TEST_ID}`
      )
      expect(screen.getByRole('button', { name: 'Copy details' })).toBeVisible()
      expect(screen.queryByRole('table')).toBeNull()
      expect(toastSuccess).toHaveBeenCalledWith('Lineage blocked', {
        description: '48 tests are no longer available to learners.',
      })
      await expectNoMoreRequests(http)
    })

    it('should hide "Resolve this case later…" without the resolve capability', async () => {
      const { http, user } = await setup(['canReview', 'canPreviewLineage', 'canBlock'])
      await openDialog(user)
      await fillAndConfirm(user)
      ;(await nextBlock(http)).request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
      expect(await screen.findByText(CASE_ID)).toBeVisible()
      expect(screen.queryByRole('link', { name: 'Resolve this case later…' })).toBeNull()
    })
  })

  describe('network failure', () => {
    it('should retry with the same idempotency key', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      const failed = await failBlockNetwork(http)

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('The request did not finish.')).toBeVisible()
      expect(
        within(alert).getByText(
          'Check your connection and retry. Retrying is safe: the block will not be applied twice.'
        )
      ).toBeVisible()
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))

      const retried = await nextBlock(http)
      expect(retried.variables).toEqual(failed)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Blocking…' })).toHaveFocus())
      retried.request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
      expect(await screen.findByText(CASE_ID)).toBeVisible()
    })

    it('should reuse the key when the same values are confirmed again after Cancel', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      const failed = await failBlockNetwork(http)

      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await openDialog(user)
      expect(screen.queryByRole('alert')).toBeNull()
      await user.click(confirmButton())

      const again = await nextBlock(http)
      expect(again.variables.idempotencyKey).toBe(failed.idempotencyKey)
      again.request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
    })

    it('should create a new key after the reason changes', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      const failed = await failBlockNetwork(http)

      await fillAndConfirm(user, OTHER_REASON)
      const changed = await nextBlock(http)
      expect(changed.variables.reason).toBe(OTHER_REASON)
      expect(changed.variables.idempotencyKey).toMatch(UUID_PATTERN)
      expect(changed.variables.idempotencyKey).not.toBe(failed.idempotencyKey)
      changed.request.flush({ data: { blockLearningTestLineage: BLOCKED } })
      await settle()
    })
  })

  describe('lineage changed', () => {
    it.each([
      ['scope', BACKEND_MESSAGES.scopeChanged],
      ['membership', BACKEND_MESSAGES.membershipChanged],
    ])(
      'should keep the reason and reload the preview from "Refresh preview" when the %s changed',
      async (_kind, message) => {
        const { http, user } = await setup()
        await openDialog(user)
        await fillAndConfirm(user)
        await failBlock(http, message, 'CONFLICT')

        const alert = await screen.findByRole('alert')
        expect(
          within(alert).getByText('The lineage changed. Refresh the preview and confirm again.')
        ).toBeVisible()
        expect(within(alert).getByText('Your reason is kept.')).toBeVisible()
        expect(screen.getByRole('textbox', { name: 'Reason' })).toHaveValue(`  ${REASON}  `)

        await user.click(within(alert).getByRole('button', { name: 'Refresh preview' }))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        const refreshed = await respondPreview(http, preview({ scopeRevision: 18 }))
        expect(refreshed.request.body).toMatchObject({ variables: { afterTestId: null } })

        await openDialog(user)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByRole('textbox', { name: 'Reason' })).toHaveValue(`  ${REASON}  `)
        expect(screen.getByRole('checkbox', { name: ACKNOWLEDGE })).toHaveAttribute(
          'aria-checked',
          'false'
        )
        await user.click(screen.getByRole('checkbox', { name: ACKNOWLEDGE }))
        await user.click(confirmButton())
        const next = await nextBlock(http)
        expect(next.variables.expectedScopeRevision).toBe(18)
        next.request.flush({ data: { blockLearningTestLineage: BLOCKED } })
        await settle()
      }
    )
  })

  describe('mapped states', () => {
    it('should show already blocked with "Resolve a case…" and only Close', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      await failBlock(http, BACKEND_MESSAGES.alreadyBlocked, 'CONFLICT')

      const alert = await screen.findByRole('alert')
      expect(
        within(alert).getByText(
          'Part of this lineage is already blocked. Continue in the existing moderation case.'
        )
      ).toBeVisible()
      expect(within(alert).getByRole('link', { name: 'Resolve a case…' })).toHaveAttribute(
        'href',
        '/cases/resolve'
      )
      expect(screen.queryByRole('textbox', { name: 'Reason' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Block lineage' })).toBeNull()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus())

      await user.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    })

    it.each([BACKEND_MESSAGES.selfOwned, BACKEND_MESSAGES.selfCase])(
      'should show self-moderation as a dialog state, not access loss (%s)',
      async (message) => {
        const { http, user, downgrade } = await setup()
        await openDialog(user)
        await fillAndConfirm(user)
        await failBlock(http, message, 'FORBIDDEN')

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Another staff member must handle this.')).toBeVisible()
        expect(
          within(alert).getByText(
            'This lineage contains a test you wrote, or a case you opened covers it.'
          )
        ).toBeVisible()
        expect(screen.getByRole('textbox', { name: 'Reason' })).toBeVisible()
        expect(downgrade).not.toHaveBeenCalled()
      }
    )

    it('should report a lost senior role to the access port and offer only Close', async () => {
      const { http, user, downgrade } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      await failBlock(http, BACKEND_MESSAGES.seniorRequired, 'FORBIDDEN')

      const alert = await screen.findByRole('alert')
      expect(
        within(alert).getByText('You no longer have permission to block lineages.')
      ).toBeVisible()
      expect(downgrade).toHaveBeenCalledWith('SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK')
      expect(screen.queryByRole('textbox', { name: 'Reason' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
    })

    it('should show not found when the anchor test is gone', async () => {
      const { http, user } = await setup()
      await openDialog(user)
      await fillAndConfirm(user)
      await failBlock(http, BACKEND_MESSAGES.notFound, 'NOT_FOUND')

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('Not found or not reviewable')).toBeVisible()
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
    })
  })
})
