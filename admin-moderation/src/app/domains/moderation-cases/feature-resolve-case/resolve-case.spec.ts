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
  ResolveLearningModerationCaseForModerationMutation,
  ResolveLearningModerationCaseForModerationMutationVariables,
} from '../../../shared/generated'
import { formatCaseDate, formatCaseDateTime } from '../model'
import { ResolveCase } from './resolve-case'

type Resolved = ResolveLearningModerationCaseForModerationMutation['resolveLearningModerationCase']

type Setup = {
  http: HttpTestingController
  user: UserEvent
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
}

const CASE_ID = 'c7d20f4a-1e83-4b96-a2c5-90e1f3b7d6a8'
const OTHER_CASE_ID = '5a1f0c3e-7d92-4b18-8e6a-0f4c2d9b7e13'
const REASON = 'Copyright holder confirmed permission (ticket 2310).'
const OTHER_REASON = 'Copyright holder confirmed permission in writing (ticket 2311).'
const CONFIRMATION = 'CONFIRM_LEARNING_MODERATION_CASE_RESOLUTION'
const DIALOG_TITLE = 'Resolve this case?'
const CLOSED_AT = '2026-12-15T10:42:00.000Z'
const EVIDENCE_UNTIL = '2027-01-14T10:42:00.000Z'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SENIOR: readonly AccessCapability[] = [
  'canReview',
  'canPreviewLineage',
  'canBlock',
  'canResolve',
]

const RESOLVED: Resolved = {
  caseId: CASE_ID,
  state: 'CLOSED',
  closedAt: CLOSED_AT,
  evidenceExpiresAt: EVIDENCE_UNTIL,
  liftedTestRestrictionCount: 3,
  liftedTopicRestrictionCount: 1,
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

async function setup(queryParams: Record<string, string> = {}): Promise<Setup> {
  const downgrade = vi.fn<AccessPort['downgrade']>()
  const access: AccessPort = {
    downgrade,
    clearSession: () => undefined,
    can: (capability) => SENIOR.includes(capability),
    currentUserId: () => null,
    reloadAccess: () => undefined,
  }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter(
        [{ path: 'cases/resolve', component: ResolveCase }],
        withComponentInputBinding()
      ),
      { provide: ACCESS_PORT, useValue: access },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/cases/resolve'], { queryParams })
  await settle()
  return { http: TestBed.inject(HttpTestingController), user: userEvent.setup(), downgrade }
}

function caseIdField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Case ID' })
}

function reasonField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Reason' })
}

async function fill(user: UserEvent, caseId: string, reason: string): Promise<void> {
  await user.clear(caseIdField())
  await user.type(caseIdField(), caseId)
  await user.clear(reasonField())
  await user.type(reasonField(), reason)
}

async function openDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Resolve case…' }))
  return screen.findByRole('alertdialog', { name: DIALOG_TITLE })
}

async function fillAndConfirm(user: UserEvent, caseId = CASE_ID, reason = REASON) {
  await fill(user, `  ${caseId}  `, `  ${reason}  `)
  await openDialog(user)
  await user.click(screen.getByRole('button', { name: 'Resolve case' }))
}

async function nextResolve(http: HttpTestingController) {
  const request: TestRequest = await vi.waitFor(() => http.expectOne('/graphql'))
  expect(request.request.body).toMatchObject({
    query: expect.stringContaining('resolveLearningModerationCase'),
  })
  const variables = (
    request.request.body as {
      variables: ResolveLearningModerationCaseForModerationMutationVariables
    }
  ).variables
  return { request, variables }
}

async function succeed(http: HttpTestingController): Promise<void> {
  ;(await nextResolve(http)).request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
  await settle()
}

async function fail(http: HttpTestingController, message: string, code: string) {
  const resolve = await nextResolve(http)
  resolve.request.flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
  return resolve.variables
}

async function failNetwork(http: HttpTestingController) {
  const resolve = await nextResolve(http)
  resolve.request.error(new ProgressEvent('error'), { status: 0 })
  await settle()
  return resolve.variables
}

async function expectNoRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

describe('ResolveCase', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.restoreAllMocks()
  })

  describe('form', () => {
    it('should show the page copy and hints', async () => {
      await setup()
      expect(screen.getByRole('heading', { level: 1, name: 'Resolve case' })).toBeVisible()
      expect(
        screen.getByText(
          'Resolving a case lifts all of its restrictions. Content blocked by other cases stays blocked. An evidence copy is kept for 30 days.'
        )
      ).toBeVisible()
      expect(
        screen.getByText(
          'From a lineage block receipt or the audit log. Cases can’t be listed or searched.'
        )
      ).toBeVisible()
      expect(screen.getByText('Shown in the audit log. 8–500 characters.')).toBeVisible()
    })

    it('should pre-fill the case ID from the query and send nothing until submitted', async () => {
      const { http } = await setup({ caseId: CASE_ID })
      expect(caseIdField()).toHaveValue(CASE_ID)
      expect(reasonField()).toHaveValue('')
      await expectNoRequests(http)
    })

    it('should start with an empty case ID without the query', async () => {
      await setup()
      expect(caseIdField()).toHaveValue('')
    })

    it('should show both errors and focus the case ID when the form is empty', async () => {
      const { http, user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Resolve case…' }))
      expect(screen.getByText('ID must be 1 to 128 characters.')).toBeVisible()
      expect(screen.getByText('Reason must be 8 to 500 characters.')).toBeVisible()
      expect(caseIdField()).toHaveFocus()
      expect(screen.queryByRole('alertdialog')).toBeNull()
      await expectNoRequests(http)
    })

    it('should reject a case ID longer than 128 characters', async () => {
      const { user } = await setup()
      await fill(user, 'x'.repeat(129), REASON)
      await user.click(screen.getByRole('button', { name: 'Resolve case…' }))
      expect(screen.getByText('ID must be 1 to 128 characters.')).toBeVisible()
      expect(screen.queryByRole('alertdialog')).toBeNull()
    })

    it('should focus the reason when only the reason is too short after trimming', async () => {
      const { user } = await setup({ caseId: CASE_ID })
      await user.type(reasonField(), '   ok    ')
      await user.click(screen.getByRole('button', { name: 'Resolve case…' }))
      expect(screen.getByText('Reason must be 8 to 500 characters.')).toBeVisible()
      expect(reasonField()).toHaveFocus()
      expect(screen.queryByRole('alertdialog')).toBeNull()
    })

    it('should confirm in a dialog with the §8.1 text, the case and Cancel focused first', async () => {
      const { http, user } = await setup({ caseId: CASE_ID })
      await user.type(reasonField(), REASON)
      const dialog = await openDialog(user)
      expect(
        within(dialog).getByText(
          'All restrictions from this case will be lifted. Content blocked by other cases stays blocked.'
        )
      ).toBeVisible()
      expect(within(dialog).getByText(CASE_ID)).toBeVisible()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())

      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await expectNoRequests(http)
      expect(reasonField()).toHaveValue(REASON)
    })
  })

  describe('success', () => {
    it('should send the trimmed values, the confirmation and a UUID key', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const { request, variables } = await nextResolve(http)
      expect(variables).toEqual({
        caseId: CASE_ID,
        reason: REASON,
        confirmation: CONFIRMATION,
        idempotencyKey: expect.stringMatching(UUID_PATTERN),
      })
      request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
      await settle()
    })

    it('should lock the form and mark the button busy while resolving', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const { request } = await nextResolve(http)

      const busy = screen.getByRole('button', { name: 'Resolving…' })
      expect(busy).toHaveAttribute('aria-busy', 'true')
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Case ID', hidden: true })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Reason', hidden: true })).toBeDisabled()
      await user.click(busy)
      await user.keyboard('{Escape}')
      expect(screen.getByRole('alertdialog', { name: DIALOG_TITLE })).toBeVisible()

      request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
      await settle()
    })

    it('should replace the form with the receipt and focus it', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      await succeed(http)

      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      const status = screen.getByRole('status')
      expect(
        within(status).getByText('Case closed · 3 test and 1 topic restrictions lifted')
      ).toBeVisible()
      expect(screen.getByText(CASE_ID)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Copy case ID' })).toBeVisible()
      expect(screen.getByText('State').nextElementSibling).toHaveTextContent('Closed')
      expect(screen.getByText('Closed at').nextElementSibling).toHaveTextContent(
        formatCaseDateTime(CLOSED_AT)
      )
      expect(screen.getByText('Evidence kept until').nextElementSibling).toHaveTextContent(
        formatCaseDate(EVIDENCE_UNTIL)
      )
      expect(screen.getByText('Lifted').nextElementSibling).toHaveTextContent(
        '3 test · 1 topic restrictions'
      )
      expect(screen.getByRole('button', { name: 'Copy details' })).toBeVisible()
      expect(screen.queryByRole('textbox', { name: 'Case ID' })).toBeNull()
      await waitFor(() =>
        expect(screen.getByText('Lifted').closest('am-resolve-case-receipt')).toHaveFocus()
      )
      await expectNoRequests(http)
    })
  })

  describe('network failure', () => {
    it('should retry with the same idempotency key', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('Couldn’t reach the server')).toBeVisible()
      expect(within(alert).getByText('Retrying is safe: nothing is applied twice.')).toBeVisible()
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))

      const retried = await nextResolve(http)
      expect(retried.variables).toEqual(failed)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Resolving…' })).toHaveFocus())
      retried.request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
      await settle()
      expect(await screen.findByText(CASE_ID)).toBeVisible()
    })

    it('should reuse the key when the same values are confirmed again after Cancel', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await openDialog(user)
      expect(screen.queryByRole('alert')).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Resolve case' }))

      const again = await nextResolve(http)
      expect(again.variables.idempotencyKey).toBe(failed.idempotencyKey)
      again.request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
      await settle()
    })

    it.each([
      ['reason', CASE_ID, OTHER_REASON],
      ['case ID', OTHER_CASE_ID, REASON],
    ])('should create a new key after the %s changes', async (_field, caseId, reason) => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await fillAndConfirm(user, caseId, reason)
      const changed = await nextResolve(http)
      expect(changed.variables).toMatchObject({ caseId, reason })
      expect(changed.variables.idempotencyKey).toMatch(UUID_PATTERN)
      expect(changed.variables.idempotencyKey).not.toBe(failed.idempotencyKey)
      changed.request.flush({ data: { resolveLearningModerationCase: RESOLVED } })
      await settle()
    })
  })

  describe('mapped errors', () => {
    it.each([
      [
        'Learning moderation case not found',
        'NOT_FOUND',
        'No case with this ID.',
        'Check the ID in the block receipt or the audit log.',
      ],
      [
        'Only open moderation cases can be resolved',
        'CONFLICT',
        'This case is already closed.',
        'Its restrictions were lifted earlier.',
      ],
      [
        'Moderation case scope cannot be resolved',
        'CONFLICT',
        'This case can’t be resolved right now.',
        'Its blocked content changed. Try again later or ask a platform administrator.',
      ],
    ])('should show "%s" with only Close', async (message, code, title, detail) => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(http, message, code)

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText(title)).toBeVisible()
      expect(within(alert).getByText(detail)).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Resolve case' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus())
      expect(downgrade).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(caseIdField()).toHaveValue(`  ${CASE_ID}  `)
    })

    it.each([
      [
        'Staff cannot resolve a moderation case they opened',
        'You opened this case. Another staff member must resolve it.',
      ],
      [
        'Staff cannot resolve a case concerning their own content',
        'This case covers content you wrote. Another staff member must resolve it.',
      ],
    ])(
      'should show self-moderation as a screen state, not access loss (%s)',
      async (message, title) => {
        const { http, user, downgrade } = await setup()
        await fillAndConfirm(user)
        await fail(http, message, 'FORBIDDEN')

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText(title)).toBeVisible()
        expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
        expect(downgrade).not.toHaveBeenCalled()
      }
    )

    it('should report a lost senior role to the access port', async () => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(http, 'Senior moderator role required to resolve a moderation case', 'FORBIDDEN')

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('Senior moderators and administrators only.')).toBeVisible()
      expect(within(alert).getByText('Your role can’t resolve cases.')).toBeVisible()
      expect(downgrade).toHaveBeenCalledWith('SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION')
      expect(screen.queryByRole('button', { name: 'Resolve case' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
    })
  })
})
