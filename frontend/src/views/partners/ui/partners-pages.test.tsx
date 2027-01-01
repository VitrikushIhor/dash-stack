import { unauthorized, useRouter } from 'next/navigation'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QUERY_ERROR_CODES, type QueryErrorCode } from '@/shared/api'
import type { LanguageProfile } from '@/entities/language-profile'
import { getMyLanguageProfile } from '@/entities/language-profile/server'
import { requireAuthenticatedUser } from '@/entities/user/server'
import { LanguageProfilePage } from './language-profile-page'
import { PartnersPage } from './partners-page'

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(),
  unauthorized: vi.fn(() => {
    throw new Error('UNAUTHORIZED')
  }),
}))
vi.mock('@/entities/user/server', () => ({ requireAuthenticatedUser: vi.fn() }))
vi.mock('@/entities/language-profile/server', () => ({
  getMyLanguageProfile: vi.fn(),
  getLanguageOptions: () => [
    { code: 'en', name: 'English' },
    { code: 'uk', name: 'Ukrainian' },
  ],
}))

const PROFILE: LanguageProfile = {
  displayName: 'Olena in Kyiv',
  avatarKey: null,
  about: null,
  timeZone: null,
  nativeLanguages: ['uk'],
  learningLanguage: 'en',
  learningLevel: 'B1',
  interests: [],
  isDiscoverable: true,
  showsPresence: true,
}

const refresh = vi.fn()

function failWith(code: QueryErrorCode) {
  vi.mocked(getMyLanguageProfile).mockResolvedValue({
    ok: false,
    error: { code, message: 'Failed' },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useRouter).mockReturnValue({ refresh } as unknown as ReturnType<
    typeof useRouter
  >)
  vi.mocked(requireAuthenticatedUser).mockResolvedValue({
    id: 'user-1',
    firstName: 'Olena',
    email: 'olena@example.test',
  })
})

describe('PartnersPage', () => {
  it('should lead a person without a profile to the form', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({ ok: true, data: null })

    render(await PartnersPage())

    expect(
      screen.getByText('Tell us which languages you speak')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Fill in my profile' })
    ).toHaveAttribute('href', '/partners/profile')
  })

  it('should not ask for a profile that exists', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({
      ok: true,
      data: PROFILE,
    })

    render(await PartnersPage())

    expect(
      screen.getByRole('heading', { name: 'Find a partner' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each([QUERY_ERROR_CODES.UNKNOWN, QUERY_ERROR_CODES.NOT_FOUND])(
    'should offer to try again after %s',
    async (code) => {
      failWith(code)

      render(await PartnersPage())

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Couldn’t load partners'
      )
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(refresh).toHaveBeenCalledOnce()
    }
  )

  it('should stop when the person is signed out', async () => {
    failWith(QUERY_ERROR_CODES.UNAUTHORIZED)

    const page = await PartnersPage()

    expect(() => render(page)).toThrow('UNAUTHORIZED')
    expect(unauthorized).toHaveBeenCalled()
  })
})

describe('LanguageProfilePage', () => {
  it('should fill the form with the saved profile', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({
      ok: true,
      data: PROFILE,
    })

    render(await LanguageProfilePage())

    expect(screen.getByLabelText('Name')).toHaveValue('Olena in Kyiv')
    expect(
      screen.getByRole('combobox', { name: 'I am learning' })
    ).toHaveTextContent('English')
  })

  it('should show no form when the saved profile cannot be read', async () => {
    failWith(QUERY_ERROR_CODES.UNKNOWN)

    render(await LanguageProfilePage())

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your profile'
    )
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
  })
})
