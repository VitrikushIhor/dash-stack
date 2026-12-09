import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningApiError } from '../api/learning-api'
import { useManageLearningPlatformRole } from '../api/mutations/use-manage-learning-platform-role'
import { useRevokeLearningPlatformRole } from '../api/mutations/use-revoke-learning-platform-role'
import { useLearningPlatformRoleAssignments } from '../api/queries/use-learning-platform-role-assignments'
import { LearningPlatformRoleManagementPage } from './learning-platform-role-management-page'

const state = vi.hoisted(() => ({
  authStatus: 'AUTHENTICATED' as string,
  assignments: [{ userId: 'user-2', role: 'MODERATOR', revision: 3 }],
  hasNextPage: false,
  fetchNextPage: vi.fn(),
  refresh: vi.fn(),
  manage: vi.fn(),
  revoke: vi.fn(),
  removeQueries: vi.fn(),
  refetch: vi.fn(),
  queryError: null as unknown,
}))

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ removeQueries: state.removeQueries }),
}))

vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'LOADING',
    ERROR: 'ERROR',
    AUTHENTICATED: 'AUTHENTICATED',
    GUEST: 'GUEST',
  },
  useCurrentUserState: vi.fn(() => ({
    authState: {
      status: state.authStatus,
      user: { id: 'admin-1' },
      message: 'Session is unavailable.',
    },
    refetch: state.refresh,
  })),
}))

vi.mock('../api/queries/use-learning-platform-role-assignments', () => ({
  useLearningPlatformRoleAssignments: vi.fn(() => ({
    data: { pages: [{ assignments: state.assignments }] },
    isPending: false,
    isError: state.queryError !== null,
    error: state.queryError,
    hasNextPage: state.hasNextPage,
    fetchNextPage: state.fetchNextPage,
    refetch: state.refresh,
  })),
}))

vi.mock('../api/mutations/use-manage-learning-platform-role', () => ({
  useManageLearningPlatformRole: vi.fn(() => ({
    mutateAsync: state.manage,
    isPending: false,
  })),
}))

vi.mock('../api/mutations/use-revoke-learning-platform-role', () => ({
  useRevokeLearningPlatformRole: vi.fn(() => ({
    mutateAsync: state.revoke,
    isPending: false,
  })),
}))

async function fillRoleChangeForm(
  user: ReturnType<typeof userEvent.setup>,
  userId: string
) {
  await user.type(screen.getByLabelText('Account user ID'), userId)
  await user.type(screen.getByLabelText('Reason'), 'Approved role assignment')
  await user.type(
    screen.getByLabelText('Confirmation'),
    'CONFIRM_PLATFORM_ROLE_CHANGE'
  )
}

describe('LearningPlatformRoleManagementPage', () => {
  beforeEach(() => {
    state.authStatus = AUTH_STATE_STATUS.AUTHENTICATED
    state.assignments = [{ userId: 'user-2', role: 'MODERATOR', revision: 3 }]
    state.hasNextPage = false
    state.queryError = null
    state.fetchNextPage.mockReset()
    state.refresh.mockReset()
    state.manage.mockReset().mockResolvedValue({ changed: true })
    state.revoke.mockReset().mockResolvedValue({ changed: true })
    state.removeQueries.mockReset()
    vi.mocked(useCurrentUserState).mockClear()
    vi.mocked(useLearningPlatformRoleAssignments).mockClear()
    vi.mocked(useManageLearningPlatformRole).mockClear()
    vi.mocked(useRevokeLearningPlatformRole).mockClear()
  })

  it('should_require_sign_in_before_loading_platform_roles', () => {
    state.authStatus = AUTH_STATE_STATUS.GUEST
    render(<LearningPlatformRoleManagementPage />)

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(useLearningPlatformRoleAssignments).not.toHaveBeenCalled()
  })

  it('should_show_current_roles_and_load_more_assignments', async () => {
    const user = userEvent.setup()
    state.hasNextPage = true
    render(<LearningPlatformRoleManagementPage />)

    expect(
      screen.getByRole('heading', { name: 'Platform roles' })
    ).toBeVisible()
    expect(screen.getByText('user-2')).toBeVisible()
    expect(screen.getByText('Moderator')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Load more roles' }))
    expect(state.fetchNextPage).toHaveBeenCalledOnce()
  })

  it('should_submit_an_audited_role_change_with_current_revision', async () => {
    const user = userEvent.setup()
    render(<LearningPlatformRoleManagementPage />)

    await user.type(screen.getByLabelText('Account user ID'), 'user-2')
    await user.selectOptions(
      screen.getByLabelText('Platform role'),
      'SENIOR_MODERATOR'
    )
    await user.type(
      screen.getByLabelText('Reason'),
      'Promoted for moderation coverage'
    )
    await user.type(
      screen.getByLabelText('Confirmation'),
      'CONFIRM_PLATFORM_ROLE_CHANGE'
    )
    await user.click(screen.getByRole('button', { name: 'Save role' }))

    expect(state.manage).toHaveBeenCalledWith(
      expect.objectContaining({
        targetUserId: 'user-2',
        role: 'SENIOR_MODERATOR',
        expectedRevision: 3,
        reason: 'Promoted for moderation coverage',
        confirmation: 'CONFIRM_PLATFORM_ROLE_CHANGE',
        idempotencyKey: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        ),
      })
    )
  })

  it('should_revoke_a_role_only_with_a_reason_and_exact_confirmation', async () => {
    const user = userEvent.setup()
    render(<LearningPlatformRoleManagementPage />)

    await user.type(
      screen.getByLabelText('Reason'),
      'Role change approved by operations'
    )
    await user.type(
      screen.getByLabelText('Confirmation'),
      'CONFIRM_PLATFORM_ROLE_CHANGE'
    )
    await user.click(screen.getByRole('button', { name: 'Revoke role' }))

    expect(state.revoke).toHaveBeenCalledWith(
      expect.objectContaining({
        targetUserId: 'user-2',
        expectedRevision: 3,
        reason: 'Role change approved by operations',
        confirmation: 'CONFIRM_PLATFORM_ROLE_CHANGE',
        idempotencyKey: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        ),
      })
    )
  })

  it('should_explain_the_required_revoke_fields_without_requesting_an_account_id', async () => {
    const user = userEvent.setup()
    render(<LearningPlatformRoleManagementPage />)

    await user.click(screen.getByRole('button', { name: 'Revoke role' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Enter a reason of 8–500 characters and the exact confirmation text.'
    )
    expect(state.revoke).not.toHaveBeenCalled()
  })

  it('should_hide_privileged_controls_when_the_server_revokes_access', async () => {
    const user = userEvent.setup()
    state.manage.mockRejectedValue(
      new LearningApiError('Platform role access is required.', 'FORBIDDEN')
    )
    render(<LearningPlatformRoleManagementPage />)

    await fillRoleChangeForm(user, 'user-3')
    await user.click(screen.getByRole('button', { name: 'Save role' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your platform role access is no longer available.'
    )
    expect(screen.queryByLabelText('Account user ID')).not.toBeInTheDocument()
    expect(state.removeQueries).toHaveBeenCalledWith({
      queryKey: ['learning-platform-role-assignments', 'admin-1'],
    })
  })

  it('should_reuse_the_operation_key_after_an_uncertain_failure', async () => {
    const user = userEvent.setup()
    state.manage
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce({ changed: true })
    render(<LearningPlatformRoleManagementPage />)

    await fillRoleChangeForm(user, 'user-3')
    await user.click(screen.getByRole('button', { name: 'Save role' }))
    const firstKey = state.manage.mock.calls[0]?.[0].idempotencyKey
    await user.click(screen.getByRole('button', { name: 'Save role' }))

    expect(state.manage.mock.calls[1]?.[0].idempotencyKey).toBe(firstKey)
  })

  it('should_clear_cached_assignments_when_a_refetch_revokes_access', async () => {
    state.queryError = new LearningApiError(
      'Platform role access is required.',
      'FORBIDDEN'
    )
    render(<LearningPlatformRoleManagementPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your platform role access is no longer available.'
    )
    await waitFor(() => {
      expect(state.removeQueries).toHaveBeenCalledWith({
        queryKey: ['learning-platform-role-assignments', 'admin-1'],
      })
    })
    expect(screen.queryByText('user-2')).not.toBeInTheDocument()
  })

  it('should_send_expired_sessions_to_sign_in', async () => {
    state.queryError = new LearningApiError('Session expired.', 'UNAUTHORIZED')
    render(<LearningPlatformRoleManagementPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session has expired. Sign in again to continue.'
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(state.removeQueries).toHaveBeenCalledWith({
      queryKey: ['learning-platform-role-assignments', 'admin-1'],
    })
  })

  it('should_refresh_assignments_and_explain_revision_conflicts', async () => {
    const user = userEvent.setup()
    state.manage.mockRejectedValue(
      new LearningApiError('The revision is stale.', 'CONFLICT')
    )
    render(<LearningPlatformRoleManagementPage />)

    await fillRoleChangeForm(user, 'user-2')
    await user.click(screen.getByRole('button', { name: 'Save role' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Assignments changed on the server.'
    )
    expect(state.refresh).toHaveBeenCalledOnce()
  })
})
