import { useRouter } from 'next/navigation'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiFieldError } from '@/shared/api'
import {
  type LanguageOption,
  type LanguageProfile,
  languageProfileApi,
} from '@/entities/language-profile'
import { LanguageProfileForm } from './language-profile-form'

vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'German' },
  { code: 'pl', name: 'Polish' },
  { code: 'uk', name: 'Ukrainian' },
]
const ACCOUNT = { firstName: 'Olena', lastName: 'Koval', avatar: null }
const PROFILE: LanguageProfile = {
  displayName: 'Olena K',
  avatarKey: null,
  about: 'I like books.',
  timeZone: 'Asia/Tokyo',
  nativeLanguages: ['uk', 'pl'],
  learningLanguage: 'en',
  learningLevel: 'B1',
  interests: ['BOOKS'],
  isDiscoverable: true,
  showsPresence: false,
}
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const FAILURE_TITLE = 'Couldn’t save your profile'

const push = vi.fn()
const refresh = vi.fn()
const saveMine = vi.spyOn(languageProfileApi, 'saveMine')

function rejection(
  statusCode: number,
  code: string,
  errors: ApiFieldError[] = []
): ApiError {
  return new ApiError(statusCode, 'Failed', {
    statusCode,
    message: 'Failed',
    error: 'Failed',
    code,
    errors,
  })
}

const save = () =>
  userEvent.click(
    screen.getByRole('button', { name: 'Save and find a partner' })
  )

async function chooseLanguage(field: RegExp, name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: field }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

function renderForm(
  props: Partial<Parameters<typeof LanguageProfileForm>[0]> = {}
) {
  return render(
    <LanguageProfileForm
      account={ACCOUNT}
      profile={PROFILE}
      languages={LANGUAGES}
      {...props}
    />
  )
}

describe('LanguageProfileForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Element.prototype.scrollIntoView = vi.fn()
    vi.mocked(useRouter).mockReturnValue({
      push,
      refresh,
    } as unknown as ReturnType<typeof useRouter>)
    saveMine.mockResolvedValue(PROFILE)
  })

  describe('values', () => {
    it('should take the name from the account and be visible for a new person', () => {
      renderForm({ profile: null })

      expect(screen.getByLabelText('Name')).toHaveValue('Olena')
      expect(screen.getByLabelText('Show me in partner search')).toBeChecked()
      expect(screen.getByLabelText('Show when I am online')).toBeChecked()
    })

    it('should send every field of the saved profile with the current time zone', async () => {
      renderForm({ account: { ...ACCOUNT, avatar: 'images/a.webp' } })

      await save()

      expect(saveMine).toHaveBeenCalledExactlyOnceWith({
        ...PROFILE,
        avatarKey: 'images/a.webp',
        timeZone: TIME_ZONE,
      })
    })

    it('should send no avatar when it is an external address', async () => {
      renderForm({
        account: { ...ACCOUNT, avatar: 'https://example.test/a.png' },
      })

      await save()

      expect(saveMine).toHaveBeenCalledWith(
        expect.objectContaining({ avatarKey: null })
      )
    })

    it('should send null for an empty text about me', async () => {
      renderForm()

      await userEvent.clear(screen.getByLabelText('About me'))
      expect(screen.getByText('Up to 300 characters')).toBeInTheDocument()
      await save()

      expect(saveMine).toHaveBeenCalledWith(
        expect.objectContaining({ about: null })
      )
    })
  })

  describe('languages', () => {
    it('should disable other languages after three native ones and explain it', async () => {
      renderForm()

      await chooseLanguage(/Native languages/, 'German')

      expect(
        screen.getByText(
          'You have chosen 3 languages. Remove one to add another.'
        )
      ).toBeInTheDocument()
      expect(screen.getByRole('option', { name: 'English' })).toHaveAttribute(
        'aria-disabled',
        'true'
      )
      expect(screen.getByRole('option', { name: 'Polish' })).toBeChecked()
    })

    it('should choose a language with the keyboard', async () => {
      renderForm()

      screen.getByRole('combobox', { name: 'I am learning' }).focus()
      await userEvent.keyboard('{ArrowDown}ger{Enter}')

      await waitFor(() =>
        expect(
          screen.getByRole('combobox', { name: 'I am learning' })
        ).toHaveTextContent('German')
      )
    })

    it('should remove the error of the learned language when it is no longer native', async () => {
      const message = 'Choose a language that is not your native one.'
      renderForm({ profile: { ...PROFILE, learningLanguage: 'pl' } })

      await save()
      expect(screen.getByText(message)).toBeInTheDocument()
      expect(
        screen.getByRole('combobox', { name: 'I am learning' })
      ).toHaveFocus()
      await chooseLanguage(/Native languages/, 'Polish')

      await waitFor(() =>
        expect(screen.queryByText(message)).not.toBeInTheDocument()
      )
      expect(saveMine).not.toHaveBeenCalled()
    })
  })

  it('should disable other interests after eight and explain it', async () => {
    renderForm({
      profile: {
        ...PROFILE,
        interests: ['ART', 'BOOKS', 'FILMS', 'GAMES', 'MUSIC', 'SPORT', 'WORK'],
      },
    })
    const group = screen.getByRole('group', { name: 'Interests, up to 8' })
    expect(within(group).getAllByRole('button')).toHaveLength(20)

    await userEvent.click(screen.getByRole('button', { name: 'Travel' }))

    expect(screen.getByRole('button', { name: 'Animals' })).toBeDisabled()
    expect(group).toHaveAccessibleDescription(
      'You have chosen 8 interests. Remove one to add another.'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Art' }))
    expect(screen.getByRole('button', { name: 'Animals' })).toBeEnabled()
  })

  describe('success', () => {
    it.each([
      [true, 'You are visible in partner search.'],
      [false, 'You are hidden from partner search.'],
    ])(
      'should go to partner search when visibility is %s',
      async (isDiscoverable, description) => {
        saveMine.mockResolvedValue({ ...PROFILE, isDiscoverable })
        renderForm()

        await save()

        expect(toast.success).toHaveBeenCalledWith('Profile saved', {
          description,
        })
        expect(push).toHaveBeenCalledExactlyOnceWith('/partners')
        expect(refresh).toHaveBeenCalledOnce()
      }
    )

    it('should save once while the first request is running', async () => {
      saveMine.mockReturnValue(new Promise(() => {}))
      renderForm()

      await save()
      await userEvent.click(screen.getByRole('button', { name: 'Saving…' }))
      await userEvent.type(screen.getByLabelText('Name'), '{Enter}')

      expect(saveMine).toHaveBeenCalledOnce()
    })
  })

  describe('failure', () => {
    it('should show the errors of the service at their fields and focus the first one', async () => {
      saveMine.mockRejectedValue(
        rejection(400, 'VALIDATION_FAILED', [
          { field: 'about', reason: 'NOT_SUPPORTED' },
          { field: 'displayName', reason: 'NOT_SUPPORTED' },
        ])
      )
      renderForm()

      await save()

      const name = screen.getByLabelText('Name')
      expect(name).toHaveFocus()
      expect(name).toBeInvalid()
      expect(name).toHaveAccessibleDescription(
        'This text has characters we can’t save. Type it again.'
      )
      expect(screen.getByLabelText('About me')).toBeInvalid()
      expect(screen.queryByText(FAILURE_TITLE)).not.toBeInTheDocument()
    })

    it.each([
      ['the service is unavailable', rejection(502, 'UPSTREAM_UNAVAILABLE')],
      ['the connection is lost', new TypeError('Failed to fetch')],
      ['no field is named', rejection(400, 'VALIDATION_FAILED')],
      [
        'the field is not in the form',
        rejection(400, 'VALIDATION_FAILED', [
          { field: 'avatarKey', reason: 'NOT_SUPPORTED' },
        ]),
      ],
    ])('should keep the values and retry when %s', async (_, error) => {
      saveMine.mockRejectedValueOnce(error)
      renderForm()
      await userEvent.type(screen.getByLabelText('Name'), 'oval')

      await save()

      expect(screen.getByRole('alert')).toHaveTextContent(FAILURE_TITLE)
      expect(screen.getByLabelText('Name')).toHaveValue('Olena Koval')
      expect(push).not.toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(saveMine).toHaveBeenCalledTimes(2)
      expect(saveMine).toHaveBeenLastCalledWith(
        expect.objectContaining({ displayName: 'Olena Koval' })
      )
      expect(push).toHaveBeenCalledWith('/partners')
    })

    it('should show no failure when the person is signed out', async () => {
      saveMine.mockRejectedValue(rejection(401, 'UNAUTHENTICATED'))
      renderForm()

      await save()

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(push).not.toHaveBeenCalled()
    })
  })

  describe('time zone', () => {
    const timeZoneError = rejection(400, 'VALIDATION_FAILED', [
      { field: 'timeZone', reason: 'NOT_SUPPORTED' },
    ])

    it('should save again without a time zone that the service rejects', async () => {
      saveMine.mockRejectedValueOnce(timeZoneError)
      renderForm()

      await save()

      expect(saveMine.mock.calls.map(([{ timeZone }]) => timeZone)).toEqual([
        TIME_ZONE,
        null,
      ])
      expect(saveMine.mock.calls[1]?.[0]).toMatchObject({
        about: PROFILE.about,
        nativeLanguages: PROFILE.nativeLanguages,
      })
      expect(push).toHaveBeenCalledWith('/partners')
    })

    it('should try without the time zone only once', async () => {
      saveMine.mockRejectedValue(timeZoneError)
      renderForm()

      await save()

      expect(saveMine).toHaveBeenCalledTimes(2)
      expect(screen.getByRole('alert')).toHaveTextContent(FAILURE_TITLE)
    })
  })
})
