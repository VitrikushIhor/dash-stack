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
  PurgeLearningContentForModerationMutation,
  PurgeLearningContentForModerationMutationVariables,
} from '../../../shared/generated'
import { formatPurgedAt } from '../model'
import { PurgeContent } from './purge-content'

type Purged = PurgeLearningContentForModerationMutation['purgeLearningContent']

type Setup = {
  http: HttpTestingController
  user: UserEvent
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
}

const TEST_ID = '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114'
const TOPIC_ID = '41b7e0c2-9a5f-4c3e-8d16-2f7a90c1e5b3'
const REASON = 'Purge requested after the case closed and the evidence period ended.'
const OTHER_REASON = 'Purge requested by legal after the evidence period ended (ticket 2412).'
const CONFIRMATION = 'CONFIRM_LEARNING_CONTENT_PERMANENT_DELETION'
const PURGED_AT = '2026-12-15T11:05:00.000Z'
const SUBMIT = 'Delete permanently'
const TEST_DANGER =
  'This permanently deletes the test and all learner attempts. This cannot be undone.'
const TOPIC_DANGER =
  'This permanently deletes the topic and all learner attempts. This cannot be undone.'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ADMIN: readonly AccessCapability[] = [
  'canReview',
  'canPreviewLineage',
  'canBlock',
  'canResolve',
  'canPurge',
  'canManageRoles',
  'canReadAudit',
]

const PURGED_TEST: Purged = {
  targetKind: 'TEST',
  targetId: TEST_ID,
  purgedAt: PURGED_AT,
  purgedTestCount: 1,
  deletedAttemptCount: 27,
}

const PURGED_TOPIC: Purged = {
  targetKind: 'TOPIC',
  targetId: TOPIC_ID,
  purgedAt: PURGED_AT,
  purgedTestCount: 4,
  deletedAttemptCount: 312,
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

async function setup(queryParams: Record<string, string> = {}): Promise<Setup> {
  const downgrade = vi.fn<AccessPort['downgrade']>()
  const access: AccessPort = {
    downgrade,
    clearSession: () => undefined,
    can: (capability) => ADMIN.includes(capability),
    currentUserId: () => null,
    reloadAccess: () => undefined,
  }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter(
        [
          { path: 'deletion', component: PurgeContent },
          { path: 'cases/resolve', children: [] },
        ],
        withComponentInputBinding()
      ),
      { provide: ACCESS_PORT, useValue: access },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigate(['/deletion'], { queryParams })
  await settle()
  return { http: TestBed.inject(HttpTestingController), user: userEvent.setup(), downgrade }
}

function targetIdField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Target ID' })
}

function reasonField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Reason' })
}

function typedField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Type DELETE to confirm' })
}

function submitButton(): HTMLElement {
  return screen.getByRole('button', { name: SUBMIT })
}

async function replace(user: UserEvent, field: HTMLElement, value: string): Promise<void> {
  await user.clear(field)
  if (value !== '') await user.type(field, value)
}

async function fill(user: UserEvent, targetId: string, reason: string, typed = 'DELETE') {
  await replace(user, targetIdField(), targetId)
  await replace(user, reasonField(), reason)
  await replace(user, typedField(), typed)
}

async function openDialog(user: UserEvent, kind: 'test' | 'topic' = 'test'): Promise<HTMLElement> {
  await user.click(submitButton())
  return screen.findByRole('alertdialog', { name: `Permanently delete this ${kind}?` })
}

async function fillAndConfirm(user: UserEvent, targetId = TEST_ID, reason = REASON) {
  await fill(user, `  ${targetId}  `, `  ${reason}  `)
  const dialog = await openDialog(user)
  await user.click(within(dialog).getByRole('button', { name: SUBMIT }))
}

async function nextPurge(http: HttpTestingController) {
  const request: TestRequest = await vi.waitFor(() => http.expectOne('/graphql'))
  expect(request.request.body).toMatchObject({
    query: expect.stringContaining('purgeLearningContent'),
  })
  const variables = (
    request.request.body as { variables: PurgeLearningContentForModerationMutationVariables }
  ).variables
  return { request, variables }
}

async function succeed(http: HttpTestingController, result: Purged = PURGED_TEST): Promise<void> {
  ;(await nextPurge(http)).request.flush({ data: { purgeLearningContent: result } })
  await settle()
}

async function fail(http: HttpTestingController, message: string, code: string) {
  const purge = await nextPurge(http)
  purge.request.flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
  return purge.variables
}

async function failNetwork(http: HttpTestingController) {
  const purge = await nextPurge(http)
  purge.request.error(new ProgressEvent('error'), { status: 0 })
  await settle()
  return purge.variables
}

async function expectNoRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

async function cancelDialog(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

describe('PurgeContent', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.restoreAllMocks()
  })

  describe('danger zone', () => {
    it('should show the page copy, the danger zone and the hints', async () => {
      await setup()
      expect(screen.getByRole('heading', { level: 1, name: 'Permanent deletion' })).toBeVisible()
      expect(
        screen.getByText(
          'Platform administrators only. Content under an open case or still kept as evidence can’t be deleted.'
        )
      ).toBeVisible()
      expect(screen.getByRole('region', { name: 'Danger zone' })).toBeVisible()
      expect(screen.getByText(TEST_DANGER)).toBeVisible()
      expect(screen.getByText('Or start from “Permanently delete” on a review page.')).toBeVisible()
      expect(screen.getByText('Shown in the audit log. 8–500 characters.')).toBeVisible()
      expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-pressed', 'true')
    })

    it.each([
      ['test', TEST_ID, 'Test', TEST_DANGER],
      ['topic', TOPIC_ID, 'Topic', TOPIC_DANGER],
    ])(
      'should pre-fill a %s from the query and send nothing',
      async (kind, targetId, label, text) => {
        const { http } = await setup({ kind, targetId })
        expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
        expect(targetIdField()).toHaveValue(targetId)
        expect(reasonField()).toHaveValue('')
        expect(typedField()).toHaveValue('')
        expect(screen.getByText(text)).toBeVisible()
        await expectNoRequests(http)
      }
    )

    it('should fall back to Test and an empty ID without a usable query', async () => {
      await setup({ kind: 'lineage' })
      expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-pressed', 'true')
      expect(targetIdField()).toHaveValue('')
    })

    it('should describe the selected kind when the toggle changes', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      expect(screen.getByText(TOPIC_DANGER)).toBeVisible()
      expect(screen.queryByText(TEST_DANGER)).toBeNull()
    })
  })

  describe('DELETE gating', () => {
    it('should keep the button disabled until the reason is valid and DELETE is typed', async () => {
      const { user } = await setup({ targetId: TEST_ID })
      expect(submitButton()).toBeDisabled()

      await user.type(reasonField(), REASON)
      expect(submitButton()).toBeDisabled()

      await user.type(typedField(), 'delete')
      expect(submitButton()).toBeDisabled()

      await replace(user, typedField(), 'DELETE')
      expect(submitButton()).toBeEnabled()

      await replace(user, reasonField(), '   short   ')
      expect(submitButton()).toBeDisabled()
    })

    it('should show the ID error and focus it instead of opening the dialog', async () => {
      const { http, user } = await setup()
      await fill(user, '', REASON)
      await user.click(submitButton())
      expect(screen.getByText('ID must be 1 to 128 characters.')).toBeVisible()
      expect(targetIdField()).toHaveFocus()
      expect(screen.queryByRole('alertdialog')).toBeNull()

      await fill(user, 'x'.repeat(129), REASON)
      await user.click(submitButton())
      expect(screen.getByText('ID must be 1 to 128 characters.')).toBeVisible()
      expect(screen.queryByRole('alertdialog')).toBeNull()
      await expectNoRequests(http)
    })

    it('should confirm in a destructive dialog with Cancel focused first', async () => {
      const { http, user } = await setup({ kind: 'topic', targetId: TOPIC_ID })
      await user.type(reasonField(), REASON)
      await user.type(typedField(), 'DELETE')
      const dialog = await openDialog(user, 'topic')
      expect(within(dialog).getByText(TOPIC_DANGER)).toBeVisible()
      expect(within(dialog).getByText(TOPIC_ID)).toBeVisible()
      const buttons = within(dialog).getAllByRole('button')
      expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Cancel', SUBMIT])
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())

      await cancelDialog(user)
      await expectNoRequests(http)
      expect(reasonField()).toHaveValue(REASON)
      expect(typedField()).toHaveValue('DELETE')
    })
  })

  describe('success', () => {
    it('should send the kind, trimmed values, the confirmation and a UUID key', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const { request, variables } = await nextPurge(http)
      expect(variables).toEqual({
        targetKind: 'TEST',
        targetId: TEST_ID,
        reason: REASON,
        confirmation: CONFIRMATION,
        idempotencyKey: expect.stringMatching(UUID_PATTERN),
      })
      request.flush({ data: { purgeLearningContent: PURGED_TEST } })
      await settle()
    })

    it('should lock the form and mark the button busy while deleting', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const { request } = await nextPurge(http)

      const busy = screen.getByRole('button', { name: 'Deleting…' })
      expect(busy).toHaveAttribute('aria-busy', 'true')
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Target ID', hidden: true })).toBeDisabled()
      expect(screen.getByRole('textbox', { name: 'Reason', hidden: true })).toBeDisabled()
      await user.click(busy)
      await user.keyboard('{Escape}')
      expect(
        screen.getByRole('alertdialog', { name: 'Permanently delete this test?' })
      ).toBeVisible()

      request.flush({ data: { purgeLearningContent: PURGED_TEST } })
      await settle()
    })

    it('should replace the danger zone with the test receipt and focus it', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      await succeed(http)

      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      const status = screen.getByRole('status')
      expect(within(status).getByText('Deleted 1 test and 27 attempts')).toBeVisible()
      expect(screen.getByText('Target').nextElementSibling).toHaveTextContent(`Test ${TEST_ID}`)
      expect(screen.getByRole('button', { name: 'Copy target ID' })).toBeVisible()
      expect(screen.getByText('Deleted at').nextElementSibling).toHaveTextContent(
        formatPurgedAt(PURGED_AT)
      )
      expect(screen.getByText('Tests deleted').nextElementSibling).toHaveTextContent('1')
      expect(screen.getByText('Attempts deleted').nextElementSibling).toHaveTextContent('27')
      expect(screen.getByRole('button', { name: 'Copy details' })).toBeVisible()
      expect(screen.queryByRole('region', { name: 'Danger zone' })).toBeNull()
      await waitFor(() =>
        expect(
          screen.getByText('Attempts deleted').closest('am-purge-content-receipt')
        ).toHaveFocus()
      )
      await expectNoRequests(http)
    })

    it('should delete a topic and count its exercises in the receipt', async () => {
      const { http, user } = await setup({ kind: 'topic', targetId: TOPIC_ID })
      await user.type(reasonField(), REASON)
      await user.type(typedField(), 'DELETE')
      const dialog = await openDialog(user, 'topic')
      await user.click(within(dialog).getByRole('button', { name: SUBMIT }))

      const { request, variables } = await nextPurge(http)
      expect(variables).toMatchObject({ targetKind: 'TOPIC', targetId: TOPIC_ID })
      request.flush({ data: { purgeLearningContent: PURGED_TOPIC } })
      await settle()

      expect(
        within(screen.getByRole('status')).getByText('Deleted 4 tests and 312 attempts')
      ).toBeVisible()
      expect(screen.getByText('Target').nextElementSibling).toHaveTextContent(`Topic ${TOPIC_ID}`)
      expect(screen.getByText('Tests deleted').nextElementSibling).toHaveTextContent(
        '4 (topic exercises)'
      )
      expect(screen.getByText('Attempts deleted').nextElementSibling).toHaveTextContent('312')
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

      const retried = await nextPurge(http)
      expect(retried.variables).toEqual(failed)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Deleting…' })).toHaveFocus())
      retried.request.flush({ data: { purgeLearningContent: PURGED_TEST } })
      await settle()
      expect(await screen.findByText('Deleted 1 test and 27 attempts')).toBeVisible()
    })

    it('should reuse the key when the same values are confirmed again after Cancel', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      await cancelDialog(user)
      const dialog = await openDialog(user)
      expect(screen.queryByRole('alert')).toBeNull()
      await user.click(within(dialog).getByRole('button', { name: SUBMIT }))

      const again = await nextPurge(http)
      expect(again.variables.idempotencyKey).toBe(failed.idempotencyKey)
      again.request.flush({ data: { purgeLearningContent: PURGED_TEST } })
      await settle()
    })

    it.each([
      ['reason', TEST_ID, OTHER_REASON],
      ['target ID', TOPIC_ID, REASON],
    ])('should create a new key after the %s changes', async (_field, targetId, reason) => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      await cancelDialog(user)
      await fillAndConfirm(user, targetId, reason)
      const changed = await nextPurge(http)
      expect(changed.variables).toMatchObject({ targetId, reason })
      expect(changed.variables.idempotencyKey).toMatch(UUID_PATTERN)
      expect(changed.variables.idempotencyKey).not.toBe(failed.idempotencyKey)
      changed.request.flush({ data: { purgeLearningContent: PURGED_TEST } })
      await settle()
    })

    it('should create a new key after the kind changes', async () => {
      const { http, user } = await setup()
      await fillAndConfirm(user)
      const failed = await failNetwork(http)

      await cancelDialog(user)
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      const dialog = await openDialog(user, 'topic')
      await user.click(within(dialog).getByRole('button', { name: SUBMIT }))
      const changed = await nextPurge(http)
      expect(changed.variables).toMatchObject({ targetKind: 'TOPIC', targetId: TEST_ID })
      expect(changed.variables.idempotencyKey).not.toBe(failed.idempotencyKey)
      changed.request.flush({ data: { purgeLearningContent: PURGED_TOPIC } })
      await settle()
    })
  })

  describe('mapped errors', () => {
    it.each([
      [
        'Content retained as moderation evidence cannot be permanently deleted yet',
        'CONFLICT',
        'This content is kept as evidence.',
        'A case closed less than 30 days ago. Try again after the evidence period ends.',
      ],
      [
        'Test is part of the current version of a live topic; remove it from the topic first',
        'CONFLICT',
        'This test is part of a published topic.',
        'It is an exercise in the current version of a live topic. Delete the topic or wait until the topic no longer uses it.',
      ],
      ['Learning test not found', 'NOT_FOUND', 'No test or topic with this ID.', undefined],
    ])('should show "%s" with only Close', async (message, code, title, detail) => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(http, message, code)

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText(title)).toBeVisible()
      if (detail) expect(within(alert).getByText(detail)).toBeVisible()
      expect(within(alert).queryByRole('link')).toBeNull()
      expect(screen.queryByRole('button', { name: SUBMIT })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus())
      expect(downgrade).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(targetIdField()).toHaveValue(`  ${TEST_ID}  `)
    })

    it('should link content under moderation to Resolve case', async () => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(
        http,
        'Content with an open moderation case or active restriction cannot be permanently deleted',
        'CONFLICT'
      )

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('This content is under moderation.')).toBeVisible()
      expect(
        within(alert).getByText(
          'An open case or an active block covers it. Resolve the case first.'
        )
      ).toBeVisible()
      expect(within(alert).getByRole('link', { name: 'Resolve case…' })).toHaveAttribute(
        'href',
        '/cases/resolve'
      )
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
      expect(downgrade).not.toHaveBeenCalled()
    })

    it('should show self-owned content as a screen state, not access loss', async () => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(http, 'Staff cannot permanently delete their own content', 'FORBIDDEN')

      const alert = await screen.findByRole('alert')
      expect(
        within(alert).getByText('You wrote this content. Another administrator must delete it.')
      ).toBeVisible()
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
      expect(downgrade).not.toHaveBeenCalled()
    })

    it('should report a lost administrator role to the access port', async () => {
      const { http, user, downgrade } = await setup()
      await fillAndConfirm(user)
      await fail(
        http,
        'Platform administrator role required to permanently delete learning content',
        'FORBIDDEN'
      )

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('Platform administrators only.')).toBeVisible()
      expect(downgrade).toHaveBeenCalledWith('PLATFORM_ADMIN_ROLE_REQUIRED_FOR_PURGE')
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    })
  })
})
