import { type ReactNode } from 'react'
import { notFound, unauthorized, useRouter } from 'next/navigation'
import {
  QueryClient,
  QueryClientProvider,
  dehydrate,
} from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QUERY_ERROR_CODES, type QueryErrorCode } from '@/shared/api'
import { socialApi } from '@/shared/api/social-api'
import {
  type ChatRequest,
  type RequestList,
  chatRequestKeys,
} from '@/entities/chat-request'
import {
  getMyCounters,
  prefetchRequestLists,
} from '@/entities/chat-request/server'
import type { LanguageProfile } from '@/entities/language-profile'
import { getMyLanguageProfile } from '@/entities/language-profile/server'
import { type Partner, partnerKeys } from '@/entities/partner'
import { getPartner, prefetchPartnerSearch } from '@/entities/partner/server'
import { requireAuthenticatedUser } from '@/entities/user/server'
import { LanguageProfilePage } from './language-profile-page'
import { PartnerNotFoundPage } from './partner-not-found-page'
import { PartnerPage } from './partner-page'
import { PartnersPage } from './partners-page'
import { RequestsPage } from './requests-page'

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(),
  unauthorized: vi.fn(() => {
    throw new Error('UNAUTHORIZED')
  }),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND')
  }),
}))
vi.mock('@/entities/partner/server', () => ({
  MISSING_PARTNER: {
    NOT_FOUND: 'NOT_FOUND',
    PROFILE_REQUIRED: 'PROFILE_REQUIRED',
  },
  getPartner: vi.fn(),
  prefetchPartnerSearch: vi.fn(),
}))
vi.mock('@/entities/chat-request/server', () => ({
  getMyCounters: vi.fn(),
  prefetchRequestLists: vi.fn(),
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

const PARTNER: Partner = {
  profile: {
    userId: 'user-2',
    displayName: 'Emma',
    avatarKey: null,
    about: null,
    nativeLanguages: ['en'],
    learningLanguage: 'uk',
    learningLevel: 'A2',
    interests: [],
  },
  activity: 'TODAY',
  isMutualMatch: false,
  request: null,
  conversationId: null,
  nextRequestAt: null,
}

const refresh = vi.fn()

function Providers({ children }: { children: ReactNode }) {
  return (
    <NuqsTestingAdapter>
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
}

const renderPage = (page: ReactNode) => render(page, { wrapper: Providers })

const openSearch = (searchParams = {}) =>
  PartnersPage({ searchParams: Promise.resolve(searchParams) })

function withProfile() {
  vi.mocked(getMyLanguageProfile).mockResolvedValue({ ok: true, data: PROFILE })
}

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
  vi.mocked(prefetchPartnerSearch).mockResolvedValue({
    mutations: [],
    queries: [],
  })
  vi.mocked(getMyCounters).mockResolvedValue({
    ok: true,
    data: { openRequests: 4, unreadMessages: 0, openGroupInvites: 0 },
  })
})

describe('PartnersPage', () => {
  it('should lead a person without a profile to the form', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({ ok: true, data: null })

    renderPage(await openSearch())

    expect(
      screen.getByText('Tell us which languages you speak')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Fill in my profile' })
    ).toHaveAttribute('href', '/partners/profile')
  })

  it('should not search for a person without a profile', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({ ok: true, data: null })

    await openSearch()

    expect(prefetchPartnerSearch).not.toHaveBeenCalled()
  })

  it('should search for native speakers of the language I learn', async () => {
    withProfile()

    renderPage(await openSearch())

    expect(prefetchPartnerSearch).toHaveBeenCalledExactlyOnceWith({
      speakers: 'native',
      language: 'en',
      level: null,
      interest: null,
    })
    expect(
      screen.getByRole('combobox', { name: 'Language' })
    ).toHaveTextContent('English')
  })

  it('should show the page that the server has loaded, without a request', async () => {
    withProfile()
    const get = vi.spyOn(socialApi, 'get')
    const serverClient = new QueryClient()
    serverClient.setQueryData(
      partnerKeys.search({
        speakers: 'native',
        language: 'en',
        level: null,
        interest: null,
      }),
      { pages: [{ items: [PARTNER], nextCursor: null }], pageParams: [null] }
    )
    vi.mocked(prefetchPartnerSearch).mockResolvedValue(dehydrate(serverClient))

    renderPage(await openSearch())

    expect(screen.getByRole('link', { name: 'Emma' })).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })

  it('should search with the filters of the URL', async () => {
    withProfile()

    await openSearch({ speakers: 'all', language: 'uk', level: 'B1' })

    expect(prefetchPartnerSearch).toHaveBeenCalledExactlyOnceWith({
      speakers: 'all',
      language: 'uk',
      level: 'B1',
      interest: null,
    })
  })

  it.each([
    [
      {
        ok: true,
        data: { openRequests: 4, unreadMessages: 0, openGroupInvites: 0 },
      },
      'Requests (4)',
    ],
    [
      {
        ok: true,
        data: { openRequests: 0, unreadMessages: 0, openGroupInvites: 0 },
      },
      'Requests',
    ],
    [{ ok: false, error: { code: 'UNKNOWN', message: 'Failed' } }, 'Requests'],
  ] as const)('should link to my requests with %o', async (counters, name) => {
    withProfile()
    vi.mocked(getMyCounters).mockResolvedValue(counters)

    renderPage(await openSearch())

    expect(screen.getByRole('link', { name })).toHaveAttribute(
      'href',
      '/partners/requests'
    )
    expect(
      screen.getByRole('link', { name: 'Edit my profile' })
    ).toHaveAttribute('href', '/partners/profile')
  })

  it.each([QUERY_ERROR_CODES.UNKNOWN, QUERY_ERROR_CODES.NOT_FOUND])(
    'should offer to try again after %s',
    async (code) => {
      failWith(code)

      renderPage(await openSearch())

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Couldn’t load partners'
      )
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(refresh).toHaveBeenCalledOnce()
    }
  )

  it('should stop when the person is signed out', async () => {
    failWith(QUERY_ERROR_CODES.UNAUTHORIZED)

    const page = await openSearch()

    expect(() => render(page)).toThrow('UNAUTHORIZED')
    expect(unauthorized).toHaveBeenCalled()
  })
})

describe('PartnerPage', () => {
  const open = () => PartnerPage({ userId: 'user-2' })

  it('should show the partner', async () => {
    vi.mocked(getPartner).mockResolvedValue({
      ok: true,
      data: { partner: PARTNER, missing: null },
    })

    renderPage(await open())

    expect(getPartner).toHaveBeenCalledWith('user-2')
    expect(
      screen.getByRole('button', { name: 'Send a request to Emma' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Emma' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All partners' })).toHaveAttribute(
      'href',
      '/partners'
    )
  })

  it('should answer not found for a person I may not see', async () => {
    vi.mocked(getPartner).mockResolvedValue({
      ok: true,
      data: { partner: null, missing: 'NOT_FOUND' },
    })

    await expect(open()).rejects.toThrow('NOT_FOUND')
    expect(notFound).toHaveBeenCalledOnce()
  })

  it('should lead to the form without a profile of my own', async () => {
    vi.mocked(getPartner).mockResolvedValue({
      ok: true,
      data: { partner: null, missing: 'PROFILE_REQUIRED' },
    })

    renderPage(await open())

    expect(
      screen.getByRole('link', { name: 'Fill in my profile' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Partner profile' })
    ).toBeInTheDocument()
  })

  it('should have one main heading when the profile is not available', () => {
    renderPage(<PartnerNotFoundPage />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Partner profile' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'This profile is not available' })
    ).toBeInTheDocument()
  })

  it('should offer to try again after a failure', async () => {
    vi.mocked(getPartner).mockResolvedValue({
      ok: false,
      error: { code: 'UNKNOWN', message: 'Failed' },
    })

    renderPage(await open())

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load this profile'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refresh).toHaveBeenCalledOnce()
  })
})

describe('RequestsPage', () => {
  it('should show both lists that the server has loaded, without a request', async () => {
    const get = vi.spyOn(socialApi, 'get')
    const serverClient = new QueryClient()
    const requests: [RequestList, ChatRequest['box'], string, number][] = [
      ['incoming', 'INCOMING', 'Hello from Emma', 1],
      ['outgoing', 'OUTGOING', 'Hello to Emma', 3],
    ]
    requests.forEach(([list, box, intro, totalCount]) =>
      serverClient.setQueryData(chatRequestKeys.list(list), {
        pages: [
          {
            items: [
              {
                id: list,
                box,
                partner: PARTNER.profile,
                intro,
                sentAt: '2027-01-01T12:00:00Z',
                expiresAt: '2027-01-15T12:00:00Z',
              },
            ],
            nextCursor: null,
            totalCount,
          },
        ],
        pageParams: [null],
      })
    )
    vi.mocked(prefetchRequestLists).mockResolvedValue(dehydrate(serverClient))

    renderPage(await RequestsPage())

    expect(
      screen.getByRole('heading', { level: 1, name: 'Requests' })
    ).toBeInTheDocument()
    expect(screen.getByText('Hello from Emma')).toBeInTheDocument()
    expect(
      screen.getByRole('tab', { name: 'Received (1)' })
    ).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Sent (3)' })).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })
})

describe('LanguageProfilePage', () => {
  it('should fill the form with the saved profile', async () => {
    vi.mocked(getMyLanguageProfile).mockResolvedValue({
      ok: true,
      data: PROFILE,
    })

    renderPage(await LanguageProfilePage())

    expect(screen.getByLabelText('Name')).toHaveValue('Olena in Kyiv')
    expect(
      screen.getByRole('combobox', { name: 'I am learning' })
    ).toHaveTextContent('English')
  })

  it('should show no form when the saved profile cannot be read', async () => {
    failWith(QUERY_ERROR_CODES.UNKNOWN)

    renderPage(await LanguageProfilePage())

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your profile'
    )
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
  })
})
