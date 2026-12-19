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
import { screen, waitFor, within } from '@testing-library/angular'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_PORT, authInterceptor, type AccessPort } from '../../../shared/api'
import type {
  ChangeLearningPlatformRoleForAdministrationMutation,
  ChangeLearningPlatformRoleForAdministrationMutationVariables,
  LearningPlatformRoleAssignmentsForAdministrationQuery,
  LearningPlatformRoleAssignmentsForAdministrationQueryVariables,
  RevokeLearningPlatformRoleForAdministrationMutationVariables,
} from '../../../shared/generated'
import { PlatformRoles } from './platform-roles'

type AssignmentPage =
  LearningPlatformRoleAssignmentsForAdministrationQuery['learningPlatformRoleAssignments']
type Managed = ChangeLearningPlatformRoleForAdministrationMutation['changeLearningPlatformRole']
type GraphqlBody<TVariables> = { query: string; variables: TVariables }

type Setup = {
  http: HttpTestingController
  user: UserEvent
  downgrade: ReturnType<typeof vi.fn<AccessPort['downgrade']>>
  reloadAccess: ReturnType<typeof vi.fn<AccessPort['reloadAccess']>>
}

const ME = 'd4c8a1f0-6e23-4b9a-8c57-1f0e9b3a2d64'
const ADMIN_2 = 'a91c4e07-2b3d-4f68-8e15-60c7d2b4f9a1'
const MODERATOR = '0c7e4a19-d83b-42f6-9a51-e6b2f0d8c347'
const NEW_USER = '5f02b8e3-91a4-4c7d-b6e0-3d18a7c2e594'
const LATER_USER = 'e4b19c2d-7a05-4e83-b6f1-28d9c0a5e716'
const REASON = 'Promoted after 6 months of reviews.'
const OTHER_REASON = 'Promoted after 7 months of careful reviews.'
const CONFIRMATION = 'CONFIRM_PLATFORM_ROLE_CHANGE'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** jsdom has no layout; a tall viewport lets the virtual table render every test row. */
const VIEWPORT_HEIGHT = 1000
const LIST_OPERATION = 'learningPlatformRoleAssignments'
const ADMIN_WARNING = 'Administrators can manage roles and permanently delete content.'

const FIRST_PAGE: AssignmentPage = {
  hasNextPage: true,
  endCursor: ME,
  assignments: [
    { userId: MODERATOR, role: 'MODERATOR', revision: 2 },
    { userId: ADMIN_2, role: 'PLATFORM_ADMIN', revision: 1 },
    { userId: ME, role: 'PLATFORM_ADMIN', revision: 3 },
  ],
}

const LAST_PAGE: AssignmentPage = {
  hasNextPage: false,
  endCursor: LATER_USER,
  assignments: [{ userId: LATER_USER, role: 'SENIOR_MODERATOR', revision: 0 }],
}

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable()
}

function operationOf(request: TestRequest): string {
  return (request.request.body as GraphqlBody<unknown>).query
}

async function nextRequest(http: HttpTestingController, operation: string): Promise<TestRequest> {
  const request: TestRequest = await vi.waitFor(() => http.expectOne('/graphql'))
  expect(operationOf(request)).toContain(operation)
  return request
}

function variablesOf<TVariables>(request: TestRequest): TVariables {
  return (request.request.body as GraphqlBody<TVariables>).variables
}

async function respondPage(http: HttpTestingController, page: AssignmentPage) {
  const request = await nextRequest(http, LIST_OPERATION)
  const variables =
    variablesOf<LearningPlatformRoleAssignmentsForAdministrationQueryVariables>(request)
  request.flush({ data: { learningPlatformRoleAssignments: page } })
  await settle()
  return variables
}

async function setup(page: AssignmentPage | null = FIRST_PAGE): Promise<Setup> {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEWPORT_HEIGHT)
  const downgrade = vi.fn<AccessPort['downgrade']>()
  const reloadAccess = vi.fn<AccessPort['reloadAccess']>()
  const access: AccessPort = {
    downgrade,
    clearSession: () => undefined,
    can: (capability) => capability === 'canManageRoles',
    currentUserId: () => ME,
    reloadAccess,
  }
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter([{ path: 'roles', component: PlatformRoles }]),
      { provide: ACCESS_PORT, useValue: access },
    ],
  })
  await RouterTestingHarness.create()
  await TestBed.inject(Router).navigateByUrl('/roles')
  await settle()
  const http = TestBed.inject(HttpTestingController)
  if (page !== null) await respondPage(http, page)
  return { http, user: userEvent.setup(), downgrade, reloadAccess }
}

function table(): HTMLElement {
  return screen.getByRole('table', { name: 'Platform role assignments' })
}

function rowOf(userId: string): HTMLElement {
  const cell = within(table()).getByText(userId)
  const row = cell.closest<HTMLElement>('[role=row]')
  if (row === null) throw new Error(`No row for ${userId}`)
  return row
}

function rowIds(): string[] {
  return within(table())
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('code')?.textContent?.trim() ?? '')
}

async function chooseRole(user: UserEvent, dialog: HTMLElement, label: string): Promise<void> {
  await user.click(within(dialog).getByRole('combobox', { name: 'Role' }))
  await user.click(await screen.findByRole('option', { name: label }))
}

async function openAssign(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Assign role…' }))
  return screen.findByRole('alertdialog', { name: 'Assign role' })
}

async function openChange(user: UserEvent, userId: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: `Change role… ${userId}` }))
  return screen.findByRole('alertdialog', { name: 'Change role' })
}

async function openRevoke(user: UserEvent, userId: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: `Revoke… ${userId}` }))
  return screen.findByRole('alertdialog', { name: 'Revoke role' })
}

async function changeTo(user: UserEvent, userId: string, label: string, reason = REASON) {
  const dialog = await openChange(user, userId)
  await chooseRole(user, dialog, label)
  await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), reason)
  await user.click(within(dialog).getByRole('button', { name: 'Change role' }))
  return dialog
}

async function revoke(user: UserEvent, userId: string, confirm = 'Revoke role') {
  const dialog = await openRevoke(user, userId)
  await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), REASON)
  await user.click(within(dialog).getByRole('button', { name: confirm }))
  return dialog
}

async function nextChange(http: HttpTestingController) {
  const request = await nextRequest(http, 'changeLearningPlatformRole')
  return {
    request,
    variables: variablesOf<ChangeLearningPlatformRoleForAdministrationMutationVariables>(request),
  }
}

async function nextRevoke(http: HttpTestingController) {
  const request = await nextRequest(http, 'revokeLearningPlatformRole')
  return {
    request,
    variables: variablesOf<RevokeLearningPlatformRoleForAdministrationMutationVariables>(request),
  }
}

async function flushChange(request: TestRequest, result: Managed): Promise<void> {
  request.flush({ data: { changeLearningPlatformRole: result } })
  await settle()
}

async function flushRevoke(request: TestRequest, targetUserId: string): Promise<void> {
  request.flush({
    data: {
      revokeLearningPlatformRole: { targetUserId, changed: true, role: null, revision: null },
    },
  })
  await settle()
}

async function failWith(request: TestRequest, message: string, code: string): Promise<void> {
  request.flush({ data: null, errors: [{ message, extensions: { code } }] })
  await settle()
}

async function failNetwork(request: TestRequest): Promise<void> {
  request.error(new ProgressEvent('error'), { status: 0 })
  await settle()
}

async function expectNoRequests(http: HttpTestingController): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await settle()
  http.expectNone('/graphql')
}

describe('PlatformRoles', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    vi.restoreAllMocks()
  })

  describe('roles table', () => {
    it('should load the first 50 assignments and show the page copy', async () => {
      const { http } = await setup(null)
      expect(screen.getByRole('status')).toHaveTextContent('Loading…')
      const variables = await respondPage(http, FIRST_PAGE)

      expect(variables).toEqual({ first: 50, afterUserId: null })
      expect(screen.getByRole('heading', { level: 1, name: 'Platform roles' })).toBeVisible()
      expect(
        screen.getByText(
          'Platform roles are separate from organization roles. An account has at most one. Names and emails aren’t available: use the exact user ID.'
        )
      ).toBeVisible()
      expect(rowIds()).toEqual([MODERATOR, ADMIN_2, ME])
      expect(within(rowOf(MODERATOR)).getByText('Moderator')).toBeVisible()
      expect(within(rowOf(ADMIN_2)).getByText('Platform administrator')).toBeVisible()
      expect(within(rowOf(ADMIN_2)).getByRole('button', { name: 'Copy user ID' })).toBeVisible()
      expect(within(table()).queryByText('3')).toBeNull()
    })

    it('should mark only the signed-in user’s row with You', async () => {
      await setup()
      expect(within(rowOf(ME)).getByText('You')).toBeVisible()
      expect(within(rowOf(ADMIN_2)).queryByText('You')).toBeNull()
      expect(within(table()).getAllByText('You')).toHaveLength(1)
    })

    it('should append the next page from the end cursor on Load more', async () => {
      const { http, user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Load more' }))
      const variables = await respondPage(http, LAST_PAGE)

      expect(variables).toEqual({ first: 50, afterUserId: ME })
      expect(rowIds()).toEqual([MODERATOR, ADMIN_2, ME, LATER_USER])
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
      expect(table()).toHaveAttribute('aria-rowcount', '5')
    })

    it('should keep the rows when a later page fails and retry the same cursor', async () => {
      const { http, user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Load more' }))
      await failNetwork(await nextRequest(http, LIST_OPERATION))

      const alert = await screen.findByRole('alert')
      expect(within(alert).getByText('Couldn’t reach the server')).toBeVisible()
      expect(rowIds()).toHaveLength(3)
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))
      expect(await respondPage(http, LAST_PAGE)).toEqual({ first: 50, afterUserId: ME })
      expect(rowIds()).toHaveLength(4)
    })

    it('should show the network panel when the first page fails and retry it', async () => {
      const { http, user } = await setup(null)
      await failNetwork(await nextRequest(http, LIST_OPERATION))

      const panel = await screen.findByRole('alert')
      expect(within(panel).getByText('Couldn’t reach the server')).toBeVisible()
      await user.click(within(panel).getByRole('button', { name: 'Retry' }))
      expect(await respondPage(http, FIRST_PAGE)).toEqual({ first: 50, afterUserId: null })
      expect(rowIds()).toHaveLength(3)
    })
  })

  describe('assign role', () => {
    it('should give a role to a new account and insert its row without a reload', async () => {
      const { http, user } = await setup()
      const dialog = await openAssign(user)
      expect(within(dialog).getByText('The ID of an existing account, up to 128 characters.'))
      expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveTextContent('Moderator')
      expect(within(dialog).queryByText(ADMIN_WARNING)).toBeNull()

      await user.type(within(dialog).getByRole('textbox', { name: 'User ID' }), `  ${NEW_USER} `)
      await chooseRole(user, dialog, 'Platform administrator')
      expect(within(dialog).getByText(ADMIN_WARNING)).toBeVisible()
      await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), `  ${REASON}  `)
      expect(within(dialog).getByText(/^Give/, { selector: 'p' })).toHaveTextContent(
        'Give Platform administrator to 5f02b8e3…?'
      )
      const buttons = within(dialog).getAllByRole('button', { name: /Cancel|Assign role/ })
      expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Cancel', 'Assign role'])
      await user.click(within(dialog).getByRole('button', { name: 'Assign role' }))

      const { request, variables } = await nextChange(http)
      expect(variables).toEqual({
        targetUserId: NEW_USER,
        role: 'PLATFORM_ADMIN',
        expectedRevision: null,
        reason: REASON,
        confirmation: CONFIRMATION,
        idempotencyKey: expect.stringMatching(UUID_PATTERN),
      })
      expect(screen.getByRole('button', { name: 'Assigning…' })).toHaveAttribute(
        'aria-busy',
        'true'
      )
      await flushChange(request, {
        targetUserId: NEW_USER,
        changed: true,
        role: 'PLATFORM_ADMIN',
        revision: 0,
      })

      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      const receipt = screen.getByRole('status')
      expect(within(receipt).getByText('Role assigned')).toBeVisible()
      expect(screen.getByText('Revision').nextElementSibling).toHaveTextContent('0')
      expect(rowIds()).toEqual([MODERATOR, NEW_USER, ADMIN_2, ME])
      expect(within(rowOf(NEW_USER)).getByText('Platform administrator')).toBeVisible()
      await expectNoRequests(http)
    })

    it('should send the loaded revision when the account already has a role', async () => {
      const { http, user } = await setup()
      const dialog = await openAssign(user)
      await user.type(within(dialog).getByRole('textbox', { name: 'User ID' }), MODERATOR)
      await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), REASON)
      await user.click(within(dialog).getByRole('button', { name: 'Assign role' }))

      const { request, variables } = await nextChange(http)
      expect(variables).toMatchObject({ role: 'MODERATOR', expectedRevision: 2 })
      await flushChange(request, {
        targetUserId: MODERATOR,
        changed: false,
        role: 'MODERATOR',
        revision: 2,
      })
      expect(screen.getByText('No change: the user already has this role.')).toBeVisible()
    })

    it('should show the ID error and keep the button disabled for an empty ID', async () => {
      const { http, user } = await setup()
      const dialog = await openAssign(user)
      const field = within(dialog).getByRole('textbox', { name: 'User ID' })
      await user.click(field)
      await user.tab()
      expect(within(dialog).getByText('ID must be 1 to 128 characters.')).toBeVisible()
      expect(within(dialog).getByRole('button', { name: 'Assign role' })).toBeDisabled()
      await expectNoRequests(http)
    })
  })

  describe('change role', () => {
    it('should change a row in place with the §10.2 sentence and Cancel focused first', async () => {
      const { http, user } = await setup()
      const dialog = await openChange(user, MODERATOR)
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
      )
      await chooseRole(user, dialog, 'Senior moderator')
      expect(within(dialog).getByText(/^Change/, { selector: 'p' })).toHaveTextContent(
        'Change 0c7e4a19… from Moderator to Senior moderator?'
      )
      expect(within(dialog).queryByText(ADMIN_WARNING)).toBeNull()
      await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), REASON)
      await user.click(within(dialog).getByRole('button', { name: 'Change role' }))

      const { request, variables } = await nextChange(http)
      expect(variables).toMatchObject({
        targetUserId: MODERATOR,
        role: 'SENIOR_MODERATOR',
        expectedRevision: 2,
        reason: REASON,
      })
      await flushChange(request, {
        targetUserId: MODERATOR,
        changed: true,
        role: 'SENIOR_MODERATOR',
        revision: 3,
      })

      expect(within(screen.getByRole('status')).getByText('Role changed')).toBeVisible()
      expect(within(rowOf(MODERATOR)).getByText('Senior moderator')).toBeVisible()
      expect(rowIds()).toEqual([MODERATOR, ADMIN_2, ME])
      await expectNoRequests(http)
    })

    it('should open the next row with a fresh, untouched form after a success', async () => {
      const { http, user } = await setup()
      await changeTo(user, MODERATOR, 'Senior moderator')
      const { request } = await nextChange(http)
      await flushChange(request, {
        targetUserId: MODERATOR,
        changed: true,
        role: 'SENIOR_MODERATOR',
        revision: 3,
      })

      const dialog = await openChange(user, ADMIN_2)
      const reason = within(dialog).getByRole('textbox', { name: 'Reason' })
      expect(reason).toHaveValue('')
      expect(reason).not.toHaveAttribute('aria-invalid', 'true')
      expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveTextContent(
        'Platform administrator'
      )
      expect(within(dialog).queryByRole('alert')).toBeNull()
    })

    it('should warn when an account becomes an administrator', async () => {
      const { user } = await setup()
      const dialog = await openChange(user, MODERATOR)
      await chooseRole(user, dialog, 'Platform administrator')
      expect(within(dialog).getByText(ADMIN_WARNING)).toBeVisible()
    })

    it('should show the neutral receipt without a revision when nothing changed', async () => {
      const { http, user } = await setup()
      await changeTo(user, ADMIN_2, 'Platform administrator')
      const { request } = await nextChange(http)
      await flushChange(request, {
        targetUserId: ADMIN_2,
        changed: false,
        role: 'PLATFORM_ADMIN',
        revision: 1,
      })

      const receipt = screen.getByRole('status')
      expect(within(receipt).getByText('No change: the user already has this role.')).toBeVisible()
      expect(screen.queryByText('Revision')).toBeNull()
      expect(screen.getByText('User ID', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
        ADMIN_2
      )
    })

    it('should run access loss when administrators take the admin role from themselves', async () => {
      const { http, user, reloadAccess } = await setup()
      await changeTo(user, ME, 'Moderator')
      const { request } = await nextChange(http)
      await flushChange(request, {
        targetUserId: ME,
        changed: true,
        role: 'MODERATOR',
        revision: 4,
      })
      expect(reloadAccess).toHaveBeenCalledTimes(1)
    })
  })

  describe('revoke role', () => {
    it('should revoke another account and remove its row without a reload', async () => {
      const { http, user, reloadAccess } = await setup()
      const dialog = await openRevoke(user, MODERATOR)
      expect(within(dialog).getByText(/^Remove/, { selector: 'p' })).toHaveTextContent(
        'Remove Moderator from 0c7e4a19…? They keep their normal account.'
      )
      expect(
        within(dialog).queryByText('You will lose access to this console immediately.')
      ).toBeNull()
      await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), REASON)
      await user.click(within(dialog).getByRole('button', { name: 'Revoke role' }))

      const { request, variables } = await nextRevoke(http)
      expect(variables).toEqual({
        targetUserId: MODERATOR,
        expectedRevision: 2,
        reason: REASON,
        confirmation: CONFIRMATION,
        idempotencyKey: expect.stringMatching(UUID_PATTERN),
      })
      await flushRevoke(request, MODERATOR)

      expect(within(screen.getByRole('status')).getByText('Role revoked')).toBeVisible()
      expect(rowIds()).toEqual([ADMIN_2, ME])
      expect(reloadAccess).not.toHaveBeenCalled()
      await expectNoRequests(http)
    })

    it('should warn administrators revoking their own role and then run access loss', async () => {
      const { http, user, reloadAccess } = await setup()
      const dialog = await openRevoke(user, ME)
      expect(within(dialog).getByText(/^Remove/, { selector: 'p' })).toHaveTextContent(
        'Remove Platform administrator from d4c8a1f0… (you)? They keep their normal account.'
      )
      expect(
        within(dialog).getByText('You will lose access to this console immediately.')
      ).toBeVisible()
      expect(
        within(dialog).getByText(
          'This is your own role. Another administrator will have to give it back.'
        )
      ).toBeVisible()
      await user.type(within(dialog).getByRole('textbox', { name: 'Reason' }), REASON)
      await user.click(within(dialog).getByRole('button', { name: 'Revoke my role' }))

      await flushRevoke((await nextRevoke(http)).request, ME)
      expect(reloadAccess).toHaveBeenCalledTimes(1)
    })
  })

  describe('errors', () => {
    it.each([
      [
        'Target account not found',
        'NOT_FOUND',
        'No account with this ID.',
        'Check the exact user ID.',
      ],
      [
        'The last platform administrator cannot be removed',
        'CONFLICT',
        'The last platform administrator can’t be removed.',
        'Assign another administrator first.',
      ],
      [
        'Invalid platform role change request',
        'BAD_REQUEST',
        'This role change isn’t allowed.',
        null,
      ],
    ])(
      'should keep the change form and show "%s" as its README copy',
      async (message, code, title, detail) => {
        const { http, user, downgrade } = await setup()
        const dialog = await changeTo(user, ADMIN_2, 'Moderator')
        await failWith((await nextChange(http)).request, message, code)

        const alert = await within(dialog).findByRole('alert')
        expect(within(alert).getByText(title)).toBeVisible()
        if (detail !== null) expect(within(alert).getByText(detail)).toBeVisible()
        expect(within(alert).queryByRole('button')).toBeNull()
        expect(within(dialog).getByRole('button', { name: 'Change role' })).toBeEnabled()
        expect(within(dialog).getByRole('textbox', { name: 'Reason' })).toHaveValue(REASON)
        expect(downgrade).not.toHaveBeenCalled()
      }
    )

    it('should map an invalid revocation to "This role change isn’t allowed."', async () => {
      const { http, user } = await setup()
      const dialog = await revoke(user, MODERATOR)
      await failWith(
        (await nextRevoke(http)).request,
        'Invalid platform role revocation request',
        'BAD_REQUEST'
      )
      const alert = await within(dialog).findByRole('alert')
      expect(within(alert).getByText('This role change isn’t allowed.')).toBeVisible()
    })

    it('should reload the list from page 1 after a revision conflict', async () => {
      const { http, user } = await setup()
      const dialog = await revoke(user, MODERATOR)
      await failWith(
        (await nextRevoke(http)).request,
        'Platform role assignment changed; reload before retrying',
        'CONFLICT'
      )

      const alert = await within(dialog).findByRole('alert')
      expect(
        within(alert).getByText('This assignment changed. Reload the list and try again.')
      ).toBeVisible()
      await user.click(within(alert).getByRole('button', { name: 'Reload' }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(await respondPage(http, FIRST_PAGE)).toEqual({ first: 50, afterUserId: null })
      expect(rowIds()).toEqual([MODERATOR, ADMIN_2, ME])
    })

    it('should report a lost admin role to the access port and offer Close only', async () => {
      const { http, user, downgrade } = await setup()
      const dialog = await changeTo(user, MODERATOR, 'Senior moderator')
      await failWith(
        (await nextChange(http)).request,
        'Platform administrator role required',
        'FORBIDDEN'
      )

      const alert = await within(dialog).findByRole('alert')
      expect(within(alert).getByText('This role change isn’t allowed.')).toBeVisible()
      expect(within(alert).getByText('Platform administrators only.')).toBeVisible()
      expect(downgrade).toHaveBeenCalledWith('PLATFORM_ADMIN_REQUIRED')
      expect(
        within(dialog)
          .getAllByRole('button')
          .map((button) => button.textContent?.trim())
      ).toEqual(['Close'])
    })
  })

  describe('idempotency', () => {
    it('should retry a network failure with the same key', async () => {
      const { http, user } = await setup()
      const dialog = await changeTo(user, MODERATOR, 'Senior moderator')
      const failed = await nextChange(http)
      await failNetwork(failed.request)

      const alert = await within(dialog).findByRole('alert')
      expect(within(alert).getByText('Retrying is safe: nothing is applied twice.')).toBeVisible()
      await user.click(within(alert).getByRole('button', { name: 'Retry' }))

      const retried = await nextChange(http)
      expect(retried.variables).toEqual(failed.variables)
      await flushChange(retried.request, {
        targetUserId: MODERATOR,
        changed: true,
        role: 'SENIOR_MODERATOR',
        revision: 3,
      })
      expect(screen.getByText('Role changed')).toBeVisible()
    })

    it('should use a new key after the reason changes', async () => {
      const { http, user } = await setup()
      const dialog = await revoke(user, MODERATOR)
      const failed = await nextRevoke(http)
      await failNetwork(failed.request)
      await within(dialog).findByRole('alert')

      const reason = within(dialog).getByRole('textbox', { name: 'Reason' })
      await user.clear(reason)
      await user.type(reason, OTHER_REASON)
      await user.click(within(dialog).getByRole('button', { name: 'Revoke role' }))

      const next = await nextRevoke(http)
      expect(next.variables.reason).toBe(OTHER_REASON)
      expect(next.variables.idempotencyKey).not.toBe(failed.variables.idempotencyKey)
      await flushRevoke(next.request, MODERATOR)
    })

    it('should turn line breaks in the reason into spaces', async () => {
      const { http, user } = await setup()
      const dialog = await openRevoke(user, MODERATOR)
      await user.type(
        within(dialog).getByRole('textbox', { name: 'Reason' }),
        'No longer{Enter}on the team.'
      )
      await user.click(within(dialog).getByRole('button', { name: 'Revoke role' }))
      const { request, variables } = await nextRevoke(http)
      expect(variables.reason).toBe('No longer on the team.')
      await flushRevoke(request, MODERATOR)
    })
  })
})
