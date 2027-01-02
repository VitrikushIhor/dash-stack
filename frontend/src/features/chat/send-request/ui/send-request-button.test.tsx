import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { type ErrorResponse, socialApi } from '@/shared/api/social-api'
import {
  type Partner,
  type PartnerContact,
  PartnerMainAction,
} from '@/entities/partner'
import { SendRequestButton } from './send-request-button'

const INTRO = 'Hi Emma! Let us talk about films.'
const SENT_REQUEST: NonNullable<Partner['request']> = {
  id: 'request-1',
  box: 'OUTGOING',
  sentAt: '2027-01-01T12:00:00Z',
  expiresAt: '2027-01-15T12:00:00Z',
}
const EMMA: Partner = {
  profile: {
    userId: 'user-1',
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

const post = vi.spyOn(socialApi, 'post')
const get = vi.spyOn(socialApi, 'get')
const onContactChange = vi.fn<(contact: PartnerContact) => void>()

type Problem = Partial<Omit<ErrorResponse, 'code'>>

const failure = (
  statusCode: number,
  code: string,
  {
    retryAfter = null,
    ...problem
  }: Problem & { retryAfter?: number | null } = {}
) =>
  new ApiError(
    statusCode,
    'Failed',
    { statusCode, message: 'Failed', error: 'Failed', code, ...problem },
    retryAfter
  )

function Emma() {
  const [partner, setPartner] = useState(EMMA)

  return (
    <div>
      <PartnerMainAction
        partner={partner}
        sendAction={
          <SendRequestButton
            recipient={partner.profile}
            onContactChange={(contact) => {
              onContactChange(contact)
              setPartner({ ...partner, ...contact })
            }}
          />
        }
      />
    </div>
  )
}

const openButton = () =>
  screen.getByRole('button', { name: 'Send a request to Emma' })
const field = () => screen.getByLabelText('Introduce yourself')
const dialog = (name: string) => screen.findByRole('dialog', { name })

async function open() {
  render(<Emma />)
  await userEvent.click(openButton())
}

async function write(text: string) {
  await userEvent.click(field())
  await userEvent.paste(text)
}

const pressSend = () =>
  userEvent.click(screen.getByRole('button', { name: 'Send request' }))

async function send(text = INTRO) {
  await open()
  await write(text)
  await pressSend()
}

describe('SendRequestButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    post.mockReset()
    get.mockReset()
    post.mockResolvedValue({
      ...SENT_REQUEST,
      partner: EMMA.profile,
      intro: INTRO,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  describe('form', () => {
    it('should explain what to write and how long it may be', async () => {
      await open()

      expect(
        await dialog('Request to chat with Emma')
      ).toHaveAccessibleDescription(
        'You can send 10 requests a day. This one stays open for 14 days.'
      )
      expect(field()).toHaveFocus()
      expect(field()).toHaveAccessibleDescription(
        'Say what you want to practise. At least 10 characters.'
      )
      expect(screen.getByText('0/300')).toBeInTheDocument()
    })

    it('should count characters like the service', async () => {
      await open()

      await write('  👋👋 hello  ')

      expect(screen.getByText('8/300')).toBeInTheDocument()
    })

    it.each([
      ['   ', 'Write a short introduction.'],
      ['  👋👋👋👋👋  ', 'Write at least 10 characters.'],
      ['a'.repeat(301), 'Use up to 300 characters.'],
    ])('should not send %j', async (text, message) => {
      await send(text)

      expect(await screen.findByText(message)).toBeInTheDocument()
      expect(field()).toBeInvalid()
      expect(field()).toHaveFocus()
      expect(post).not.toHaveBeenCalled()
    })

    it.each([10, 300])('should send %i characters', async (length) => {
      await send('👋'.repeat(length))

      expect(post).toHaveBeenCalledOnce()
    })

    it('should keep the text when the dialog is closed by mistake', async () => {
      await open()
      await write(INTRO)

      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(openButton()).toHaveFocus())
      await userEvent.click(openButton())

      expect(field()).toHaveValue(INTRO)
    })
  })

  describe('success', () => {
    it('should send the text once and show the new state with the focus on it', async () => {
      const success = vi.spyOn(toast, 'success')

      await send(`  ${INTRO}  `)

      const sent = await screen.findByText('Request sent')
      await waitFor(() => expect(sent).toHaveFocus())
      expect(post).toHaveBeenCalledExactlyOnceWith('/v1/requests', {
        recipientId: 'user-1',
        intro: INTRO,
      })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(success).toHaveBeenCalledWith('Request sent', {
        description: 'The chat opens when Emma accepts.',
      })
    })

    it('should not send twice or close while it is sending', async () => {
      post.mockReturnValue(new Promise(() => undefined))
      await send()

      await userEvent.click(screen.getByRole('button', { name: 'Sending…' }))
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await userEvent.keyboard('{Escape}')

      expect(post).toHaveBeenCalledOnce()
      expect(field()).toHaveValue(INTRO)
    })
  })

  describe('failure that can be tried again', () => {
    it.each([
      ['without a connection', new TypeError('Failed to fetch')],
      ['when the service is down', failure(502, 'UPSTREAM_UNAVAILABLE')],
      [
        'after an error that the form does not show',
        failure(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'recipientId', reason: 'NOT_SUPPORTED' }],
        }),
      ],
    ])('should keep the text %s', async (_name, error) => {
      post.mockRejectedValueOnce(error)
      await send()

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t send your request'
      )
      expect(field()).toHaveValue(INTRO)
      await pressSend()

      expect(await screen.findByText('Request sent')).toBeInTheDocument()
      expect(post).toHaveBeenCalledTimes(2)
    })

    it('should not blame the connection when I am signed out', async () => {
      post.mockRejectedValueOnce(failure(401, 'UNAUTHORIZED'))
      await send()

      expect(
        await screen.findByRole('button', { name: 'Send request' })
      ).toHaveAttribute('aria-disabled', 'false')
      expect(post).toHaveBeenCalledOnce()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(field()).toHaveValue(INTRO)
    })

    it('should show the wrong text at the field', async () => {
      post.mockRejectedValueOnce(
        failure(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'intro', reason: 'NOT_SUPPORTED' }],
        })
      )
      await send()

      expect(
        await screen.findByText(
          'This text has characters we can’t save. Type it again.'
        )
      ).toBeInTheDocument()
      expect(field()).toBeInvalid()
      expect(field()).toHaveValue(INTRO)
    })

    it('should name the seconds of a short wait and not blame the day', async () => {
      post.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', {
          retryAfter: 34,
          nextAttemptAt: '2027-01-01T12:00:34Z',
        })
      )
      await send()

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Wait 34 seconds, then try again.'
      )
      expect(screen.queryByText(/10 requests today/)).not.toBeInTheDocument()
      expect(field()).toHaveValue(INTRO)
    })
  })

  describe('daily limit', () => {
    it.each([
      ['2027-01-02T07:39:12.345+00:00', 'tomorrow at 09:40'],
      ['2027-01-01T16:20:00+00:00', 'today at 18:20'],
      ['2027-01-01T21:59:30+00:00', 'tomorrow at 00:00'],
    ])('should say when %s is', async (nextAttemptAt, time) => {
      vi.stubEnv('TZ', 'Europe/Kyiv')
      vi.useFakeTimers({
        now: new Date('2027-01-01T12:00:00Z'),
        toFake: ['Date'],
      })
      post.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', { retryAfter: 61, nextAttemptAt })
      )
      await send()

      expect(
        await dialog('You have sent 10 requests today')
      ).toHaveAccessibleDescription(
        `You can send the next one ${time}. People you already asked can still answer.`
      )
    })

    it('should keep the text for the next try', async () => {
      post.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', {
          retryAfter: 4_000,
          nextAttemptAt: '2027-01-02T07:39:12Z',
        })
      )
      await send()

      await userEvent.click(await screen.findByRole('button', { name: 'OK' }))
      await waitFor(() => expect(openButton()).toHaveFocus())
      await userEvent.click(openButton())

      expect(field()).toHaveValue(INTRO)
      expect(onContactChange).not.toHaveBeenCalled()
    })
  })

  describe('request that cannot be sent', () => {
    it('should lead to the request of the other person', async () => {
      const contact = {
        ...EMMA,
        request: { ...SENT_REQUEST, box: 'INCOMING' as const },
      }
      post.mockRejectedValueOnce(
        failure(409, 'ALREADY_PENDING', { box: 'INCOMING' })
      )
      get.mockResolvedValueOnce(contact)
      await send()

      const message = await dialog('Emma has already sent you a request')
      expect(message).toHaveAccessibleDescription(
        'You do not need to send another one. Accept it to open the chat.'
      )
      expect(
        within(message).getByRole('link', { name: 'Open requests' })
      ).toHaveAttribute('href', '/partners/requests')
      await userEvent.click(
        within(message).getByRole('button', { name: 'Close' })
      )

      const answer = await screen.findByRole('link', {
        name: 'Answer the request from Emma',
      })
      await waitFor(() => expect(answer).toHaveFocus())
    })

    it('should lead to my own request from another tab', async () => {
      post.mockRejectedValueOnce(
        failure(409, 'ALREADY_PENDING', { box: 'OUTGOING' })
      )
      get.mockResolvedValueOnce({ ...EMMA, request: SENT_REQUEST })
      await send()

      const message = await dialog('You have already sent Emma a request')
      expect(
        within(message).getByRole('link', { name: 'Open requests' })
      ).toHaveAttribute('href', '/partners/requests?tab=sent')
      await userEvent.keyboard('{Escape}')

      expect(await screen.findByText('Request sent')).toBeInTheDocument()
    })

    it('should say that it is not allowed, show the text and the next time', async () => {
      post.mockRejectedValueOnce(failure(403, 'NOT_ALLOWED'))
      get.mockResolvedValueOnce({
        ...EMMA,
        nextRequestAt: '2027-01-31T12:00:00Z',
      })
      await send()

      const message = await dialog('We can’t send this request')
      expect(message).toHaveAccessibleDescription(
        /^This person can’t receive requests from you right now\. You can send a new request from/
      )
      expect(within(message).getByText(INTRO)).toBeInTheDocument()
      await userEvent.click(
        within(message).getByRole('button', { name: 'Close' })
      )

      expect(
        await screen.findByText(/You can send a new request from/)
      ).toBeInTheDocument()
    })

    it('should open the chat that we already have', async () => {
      post.mockRejectedValueOnce(failure(403, 'NOT_ALLOWED'))
      get.mockResolvedValueOnce({ ...EMMA, conversationId: 'chat-1' })
      await send()

      const message = await dialog('You already have a chat with Emma')
      expect(
        within(message).getByRole('link', { name: 'Open chat' })
      ).toHaveAttribute('href', '/chat/chat-1')
    })

    it('should explain it also when the partner cannot be read', async () => {
      post.mockRejectedValueOnce(failure(403, 'NOT_ALLOWED'))
      get.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      await send()

      expect(
        await dialog('We can’t send this request')
      ).toHaveAccessibleDescription(
        'This person can’t receive requests from you right now.'
      )
    })

    it('should not say why a person is not available', async () => {
      post.mockRejectedValueOnce(failure(404, 'NOT_FOUND'))
      await send()

      const message = await dialog('This profile is not available')
      expect(within(message).getByText(INTRO)).toBeInTheDocument()
    })

    it('should lead to the form without a profile of my own', async () => {
      post.mockRejectedValueOnce(failure(404, 'PROFILE_REQUIRED'))
      await send()

      expect(
        await screen.findByRole('link', { name: 'Fill in my profile' })
      ).toHaveAttribute('href', '/partners/profile')
    })
  })
})
