import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { LanguageOption } from '@/entities/language-profile'
import type { Partner } from '@/entities/partner'
import { PartnerCard } from './partner-card'
import { PartnerProfile } from './partner-profile'

const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi' },
  { code: 'uk', name: 'Ukrainian' },
]
const REQUEST: NonNullable<Partner['request']> = {
  id: 'request-1',
  box: 'INCOMING',
  sentAt: '2027-01-01T12:00:00Z',
  expiresAt: '2027-01-15T12:00:00Z',
}
const EMMA: Partner = {
  profile: {
    userId: 'user-1',
    displayName: 'Emma',
    avatarKey: null,
    about: 'I moved to Kyiv last year.',
    nativeLanguages: ['en', 'hi'],
    learningLanguage: 'uk',
    learningLevel: 'A2',
    interests: ['TRAVEL', 'COOKING'],
  },
  activity: 'THIS_WEEK',
  isMutualMatch: true,
  request: null,
  conversationId: null,
  nextRequestAt: null,
}
const SEND_ACTION = <button type='button'>Send a request</button>

describe.each([
  ['PartnerCard', PartnerCard],
  ['PartnerProfile', PartnerProfile],
])('%s', (_name, View) => {
  const show = (change: Partial<Partner> = {}, sendAction = SEND_ACTION) =>
    render(
      <View
        partner={{ ...EMMA, ...change }}
        languages={LANGUAGES}
        sendAction={sendAction}
      />
    )

  it('should show what the person speaks, learns and likes', () => {
    show()

    expect(screen.getByRole('heading', { name: 'Emma' })).toBeInTheDocument()
    expect(screen.getByText('English, Hindi')).toBeInTheDocument()
    expect(screen.getByText('Ukrainian')).toHaveTextContent('Ukrainian A2')
    expect(screen.getByText('Travel')).toBeInTheDocument()
    expect(screen.getByText('Cooking')).toBeInTheDocument()
    expect(screen.getByText('I moved to Kyiv last year.')).toBeInTheDocument()
    expect(screen.getByText('Active this week')).toBeInTheDocument()
    expect(screen.getByText(/You can help each other/)).toBeInTheDocument()
  })

  it.each(['B1', 'B2'] as const)(
    'should use the readable text colour for %s',
    (learningLevel) => {
      show({ profile: { ...EMMA.profile, learningLevel } })

      const level = screen.getByText(learningLevel)
      expect(level).toHaveClass('text-foreground')
      expect(level).not.toHaveClass('text-primary')
    }
  )

  it('should not promise help without a mutual match', () => {
    show({ isMutualMatch: false })

    expect(
      screen.queryByText(/You can help each other/)
    ).not.toBeInTheDocument()
  })

  it('should open the chat', () => {
    show({ conversationId: 'chat-1' })

    expect(
      screen.getByRole('link', { name: 'Open chat with Emma' })
    ).toHaveAttribute('href', '/chat/chat-1')
  })

  it('should lead to the request that waits for my answer', () => {
    show({ request: REQUEST })

    expect(
      screen.getByRole('link', { name: 'Answer the request from Emma' })
    ).toHaveAttribute('href', '/partners/requests')
  })

  it('should say that my request is sent', () => {
    show({ request: { ...REQUEST, box: 'OUTGOING' } })

    expect(screen.getByText('Request sent')).toBeInTheDocument()
  })

  it('should say from when I can ask again', () => {
    const nextRequestAt = '2027-01-31T12:00:00Z'
    show({ nextRequestAt })

    expect(
      screen.getByText(/You can send a new request from/)
    ).toHaveTextContent(/from \d+ \w+, \d\d:\d\d\.$/)
    expect(screen.getByRole('time')).toHaveAttribute('datetime', nextRequestAt)
  })

  it('should offer to send a request when nothing is between us', () => {
    show()

    expect(
      screen.getByRole('button', { name: 'Send a request' })
    ).toBeInTheDocument()
  })

  it.each<Partial<Partner>>([
    { conversationId: 'chat-1' },
    { request: REQUEST },
    { request: { ...REQUEST, box: 'OUTGOING' } },
    { nextRequestAt: '2027-01-31T12:00:00Z' },
  ])('should not offer to send a request with %o', (change) => {
    show(change)

    expect(
      screen.queryByRole('button', { name: 'Send a request' })
    ).not.toBeInTheDocument()
  })
})

describe('PartnerCard', () => {
  it('should have one link to the profile and no dead button', () => {
    render(<PartnerCard partner={EMMA} languages={LANGUAGES} />)

    expect(screen.getByRole('link')).toHaveAccessibleName('Emma')
    expect(screen.getByRole('link')).toHaveAttribute('href', '/partners/user-1')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
