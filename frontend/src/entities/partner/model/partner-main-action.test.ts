import { describe, expect, it } from 'vitest'
import { getPartnerMainAction } from './partner-main-action'
import type { Partner } from './types'

type Contact = Pick<Partner, 'conversationId' | 'request' | 'nextRequestAt'>

const NEXT_REQUEST_AT = '2027-01-31T12:00:00Z'

const requestIn = (
  box: 'INCOMING' | 'OUTGOING'
): NonNullable<Partner['request']> => ({
  id: 'request-1',
  box,
  sentAt: '2027-01-01T12:00:00Z',
  expiresAt: '2027-01-15T12:00:00Z',
})

const CASES: [string, Contact, ReturnType<typeof getPartnerMainAction>][] = [
  [
    'a chat before everything else',
    {
      conversationId: 'chat-1',
      request: requestIn('INCOMING'),
      nextRequestAt: NEXT_REQUEST_AT,
    },
    { kind: 'OPEN_CHAT', conversationId: 'chat-1' },
  ],
  [
    'an answer before the wait for my own request',
    {
      conversationId: null,
      request: requestIn('INCOMING'),
      nextRequestAt: NEXT_REQUEST_AT,
    },
    { kind: 'ANSWER' },
  ],
  [
    'my open request before the wait',
    {
      conversationId: null,
      request: requestIn('OUTGOING'),
      nextRequestAt: NEXT_REQUEST_AT,
    },
    { kind: 'SENT' },
  ],
  [
    'the wait before sending',
    { conversationId: null, request: null, nextRequestAt: NEXT_REQUEST_AT },
    { kind: 'WAIT', nextRequestAt: NEXT_REQUEST_AT },
  ],
  [
    'sending when nothing is between us',
    { conversationId: null, request: null, nextRequestAt: null },
    { kind: 'SEND' },
  ],
]

describe('getPartnerMainAction', () => {
  it.each(CASES)('should choose %s', (_name, contact, action) => {
    expect(getPartnerMainAction(contact)).toEqual(action)
  })
})
